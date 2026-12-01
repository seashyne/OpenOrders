package store

import (
	"context"
	"fmt"
	"time"

	"openorders/internal/model"
)

// Overview assembles the dashboard KPI payload.
func (s *Store) Overview(ctx context.Context) (model.DashboardStats, error) {
	stats := model.DashboardStats{
		OrderStatusBreakdown: map[string]int{},
		ChannelBreakdown:     []model.ChannelStat{},
		RecentOrders:         []model.Order{},
		TopProducts:          []model.ProductStat{},
		DailyRevenue:         []model.DailyRevenue{},
	}

	err := s.db.QueryRow(ctx, `
		SELECT
			count(*) FILTER (WHERE status <> 'cancelled'),
			COALESCE(SUM(grand_total) FILTER (WHERE status <> 'cancelled'), 0),
			count(*) FILTER (WHERE status IN ('pending','paid','processing')),
			count(*) FILTER (WHERE fulfillment_status = 'unfulfilled' AND status <> 'cancelled'),
			count(*)
		FROM orders`,
	).Scan(&stats.TotalOrders, &stats.RevenueTotal, &stats.OpenOrders,
		&stats.PendingFulfillment, &stats.TotalOrders)
	if err != nil {
		return stats, fmt.Errorf("overview totals: %w", err)
	}

	// The query above reuses TotalOrders for the raw count; recompute cleanly.
	if err := s.db.QueryRow(ctx, `SELECT count(*) FROM orders`).Scan(&stats.TotalOrders); err != nil {
		return stats, fmt.Errorf("overview count: %w", err)
	}

	today := time.Now().UTC().Truncate(24 * time.Hour)
	if err := s.db.QueryRow(ctx, `
		SELECT count(*), COALESCE(SUM(grand_total), 0)
		FROM orders
		WHERE ordered_at >= $1 AND status <> 'cancelled'`, today,
	).Scan(&stats.OrdersToday, &stats.RevenueToday); err != nil {
		return stats, fmt.Errorf("overview today: %w", err)
	}

	if err := s.db.QueryRow(ctx, `SELECT count(*) FROM channels WHERE status = 'active'`).Scan(&stats.ActiveChannels); err != nil {
		return stats, fmt.Errorf("overview channels: %w", err)
	}
	if err := s.db.QueryRow(ctx, `SELECT count(*) FROM products`).Scan(&stats.TotalProducts); err != nil {
		return stats, fmt.Errorf("overview products: %w", err)
	}
	if err := s.db.QueryRow(ctx, `
		SELECT count(*) FROM inventories
		WHERE (on_hand - reserved) <= low_stock_threshold`,
	).Scan(&stats.LowStockItems); err != nil {
		return stats, fmt.Errorf("overview low stock: %w", err)
	}

	// Order status breakdown.
	rows, err := s.db.Query(ctx, `SELECT status, count(*) FROM orders GROUP BY status`)
	if err != nil {
		return stats, fmt.Errorf("overview status breakdown: %w", err)
	}
	for rows.Next() {
		var status string
		var count int
		if err := rows.Scan(&status, &count); err != nil {
			rows.Close()
			return stats, fmt.Errorf("scan status breakdown: %w", err)
		}
		stats.OrderStatusBreakdown[status] = count
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return stats, fmt.Errorf("rows status breakdown: %w", err)
	}

	// Channel breakdown.
	crows, err := s.db.Query(ctx, `
		SELECT c.id, c.code, c.name, count(o.id), COALESCE(SUM(o.grand_total), 0)
		FROM channels c
		LEFT JOIN orders o ON o.channel_id = c.id AND o.status <> 'cancelled'
		GROUP BY c.id, c.code, c.name
		ORDER BY 5 DESC`)
	if err != nil {
		return stats, fmt.Errorf("overview channel breakdown: %w", err)
	}
	for crows.Next() {
		var cs model.ChannelStat
		if err := crows.Scan(&cs.ChannelID, &cs.ChannelCode, &cs.ChannelName, &cs.OrderCount, &cs.Revenue); err != nil {
			crows.Close()
			return stats, fmt.Errorf("scan channel breakdown: %w", err)
		}
		stats.ChannelBreakdown = append(stats.ChannelBreakdown, cs)
	}
	crows.Close()
	if err := crows.Err(); err != nil {
		return stats, fmt.Errorf("rows channel breakdown: %w", err)
	}

	// Recent orders.
	recent, err := s.ListOrders(ctx, OrderFilter{Page: 1, PageSize: 8})
	if err != nil {
		return stats, fmt.Errorf("overview recent orders: %w", err)
	}
	stats.RecentOrders = recent.Items

	// Top products.
	prows, err := s.db.Query(ctx, `
		SELECT COALESCE(oi.product_id::text, ''), oi.sku, oi.name,
		       COALESCE(SUM(oi.quantity), 0), COALESCE(SUM(oi.total), 0)
		FROM order_items oi
		JOIN orders o ON o.id = oi.order_id
		WHERE o.status <> 'cancelled'
		GROUP BY oi.product_id, oi.sku, oi.name
		ORDER BY 5 DESC
		LIMIT 5`)
	if err != nil {
		return stats, fmt.Errorf("overview top products: %w", err)
	}
	for prows.Next() {
		var ps model.ProductStat
		if err := prows.Scan(&ps.ProductID, &ps.SKU, &ps.Name, &ps.UnitsSold, &ps.Revenue); err != nil {
			prows.Close()
			return stats, fmt.Errorf("scan top products: %w", err)
		}
		stats.TopProducts = append(stats.TopProducts, ps)
	}
	prows.Close()
	if err := prows.Err(); err != nil {
		return stats, fmt.Errorf("rows top products: %w", err)
	}

	// Daily revenue for the last 14 days.
	drows, err := s.db.Query(ctx, `
		SELECT to_char(d.day, 'YYYY-MM-DD'),
		       COALESCE(count(o.id), 0),
		       COALESCE(SUM(o.grand_total), 0)
		FROM generate_series(
			date_trunc('day', now()) - interval '13 days',
			date_trunc('day', now()),
			interval '1 day') AS d(day)
		LEFT JOIN orders o
			ON date_trunc('day', o.ordered_at) = d.day AND o.status <> 'cancelled'
		GROUP BY d.day
		ORDER BY d.day`)
	if err != nil {
		return stats, fmt.Errorf("overview daily revenue: %w", err)
	}
	for drows.Next() {
		var dr model.DailyRevenue
		if err := drows.Scan(&dr.Date, &dr.Orders, &dr.Revenue); err != nil {
			drows.Close()
			return stats, fmt.Errorf("scan daily revenue: %w", err)
		}
		stats.DailyRevenue = append(stats.DailyRevenue, dr)
	}
	drows.Close()
	if err := drows.Err(); err != nil {
		return stats, fmt.Errorf("rows daily revenue: %w", err)
	}

	return stats, nil
}

// SyncLogFilter narrows a sync log listing query.
type SyncLogFilter struct {
	ChannelID string
	Page      int
	PageSize  int
}

// ListSyncLogs returns a page of channel sync attempts.
func (s *Store) ListSyncLogs(ctx context.Context, f SyncLogFilter) (model.Page[model.SyncLog], error) {
	where := []string{"1=1"}
	args := []any{}
	if f.ChannelID != "" {
		args = append(args, f.ChannelID)
		where = append(where, fmt.Sprintf("l.channel_id = $%d", len(args)))
	}
	cond := "1=1"
	if len(where) > 1 {
		cond = where[0]
		for _, w := range where[1:] {
			cond += " AND " + w
		}
	}

	var total int
	if err := s.db.QueryRow(ctx, `SELECT count(*) FROM sync_logs l WHERE `+cond, args...).Scan(&total); err != nil {
		return model.Page[model.SyncLog]{}, fmt.Errorf("count sync logs: %w", err)
	}

	offset := (f.Page - 1) * f.PageSize
	qargs := append(append([]any{}, args...), f.PageSize, offset)
	rows, err := s.db.Query(ctx, `
		SELECT l.id, l.channel_id, c.code, l.status, l.imported_orders, l.synced_products,
		       l.message, l.started_at, l.finished_at
		FROM sync_logs l
		JOIN channels c ON c.id = l.channel_id
		WHERE `+cond+`
		ORDER BY l.started_at DESC
		LIMIT $`+fmt.Sprint(len(args)+1)+` OFFSET $`+fmt.Sprint(len(args)+2), qargs...)
	if err != nil {
		return model.Page[model.SyncLog]{}, fmt.Errorf("list sync logs: %w", err)
	}
	defer rows.Close()

	items := []model.SyncLog{}
	for rows.Next() {
		var l model.SyncLog
		if err := rows.Scan(&l.ID, &l.ChannelID, &l.ChannelCode, &l.Status, &l.ImportedOrders,
			&l.SyncedProducts, &l.Message, &l.StartedAt, &l.FinishedAt); err != nil {
			return model.Page[model.SyncLog]{}, fmt.Errorf("scan sync log: %w", err)
		}
		items = append(items, l)
	}
	if err := rows.Err(); err != nil {
		return model.Page[model.SyncLog]{}, fmt.Errorf("rows sync logs: %w", err)
	}
	return model.Page[model.SyncLog]{Items: items, Total: total, Page: f.Page, PageSize: f.PageSize}, nil
}

// RecordSyncLog writes a sync attempt record.
func (s *Store) RecordSyncLog(ctx context.Context, l model.SyncLog) error {
	_, err := s.db.Exec(ctx, `
		INSERT INTO sync_logs (id, channel_id, status, imported_orders, synced_products, message, started_at, finished_at)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
		l.ID, l.ChannelID, l.Status, l.ImportedOrders, l.SyncedProducts, l.Message, l.StartedAt, l.FinishedAt)
	if err != nil {
		return fmt.Errorf("record sync log: %w", err)
	}
	return nil
}
