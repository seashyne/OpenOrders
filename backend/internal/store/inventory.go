package store

import (
	"context"
	"fmt"
	"strings"

	"openorders/internal/model"
)

// InventoryFilter narrows an inventory listing query.
type InventoryFilter struct {
	Query    string
	LowStock bool
	Page     int
	PageSize int
}

// ListInventory returns a page of inventory records.
func (s *Store) ListInventory(ctx context.Context, f InventoryFilter) (model.Page[model.Inventory], error) {
	where := []string{"1=1"}
	args := []any{}
	if f.Query != "" {
		args = append(args, "%"+strings.ToLower(f.Query)+"%")
		where = append(where, fmt.Sprintf("(lower(p.sku) LIKE $%d OR lower(p.name) LIKE $%d)", len(args), len(args)))
	}
	if f.LowStock {
		where = append(where, "(i.on_hand - i.reserved) <= i.low_stock_threshold")
	}
	cond := strings.Join(where, " AND ")

	var total int
	if err := s.db.QueryRow(ctx, `
		SELECT count(*) FROM inventories i
		JOIN products p ON p.id = i.product_id
		WHERE `+cond, args...).Scan(&total); err != nil {
		return model.Page[model.Inventory]{}, fmt.Errorf("count inventory: %w", err)
	}

	offset := (f.Page - 1) * f.PageSize
	qargs := append(append([]any{}, args...), f.PageSize, offset)
	rows, err := s.db.Query(ctx, `
		SELECT i.id, i.product_id, p.sku, p.name, i.on_hand, i.reserved,
		       i.low_stock_threshold, i.location, i.updated_at
		FROM inventories i
		JOIN products p ON p.id = i.product_id
		WHERE `+cond+`
		ORDER BY (i.on_hand - i.reserved) ASC, p.sku
		LIMIT $`+fmt.Sprint(len(args)+1)+` OFFSET $`+fmt.Sprint(len(args)+2), qargs...)
	if err != nil {
		return model.Page[model.Inventory]{}, fmt.Errorf("list inventory: %w", err)
	}
	defer rows.Close()

	items := []model.Inventory{}
	for rows.Next() {
		var inv model.Inventory
		if err := rows.Scan(&inv.ID, &inv.ProductID, &inv.SKU, &inv.ProductName, &inv.OnHand,
			&inv.Reserved, &inv.LowStockThreshold, &inv.Location, &inv.UpdatedAt); err != nil {
			return model.Page[model.Inventory]{}, fmt.Errorf("scan inventory: %w", err)
		}
		inv.Available = inv.OnHand - inv.Reserved
		inv.IsLowStock = inv.Available <= inv.LowStockThreshold
		items = append(items, inv)
	}
	if err := rows.Err(); err != nil {
		return model.Page[model.Inventory]{}, fmt.Errorf("rows inventory: %w", err)
	}
	return model.Page[model.Inventory]{Items: items, Total: total, Page: f.Page, PageSize: f.PageSize}, nil
}

// GetInventory loads the inventory record for a product, creating a zeroed one if missing.
func (s *Store) GetInventory(ctx context.Context, productID string) (model.Inventory, error) {
	if _, err := s.db.Exec(ctx,
		`INSERT INTO inventories (id, product_id) VALUES ($1, $2) ON CONFLICT (product_id) DO NOTHING`,
		newID(), productID); err != nil {
		return model.Inventory{}, fmt.Errorf("ensure inventory: %w", err)
	}
	var inv model.Inventory
	err := s.db.QueryRow(ctx, `
		SELECT i.id, i.product_id, p.sku, p.name, i.on_hand, i.reserved,
		       i.low_stock_threshold, i.location, i.updated_at
		FROM inventories i
		JOIN products p ON p.id = i.product_id
		WHERE i.product_id = $1`, productID,
	).Scan(&inv.ID, &inv.ProductID, &inv.SKU, &inv.ProductName, &inv.OnHand, &inv.Reserved,
		&inv.LowStockThreshold, &inv.Location, &inv.UpdatedAt)
	if err != nil {
		if isNoRows(err) {
			return model.Inventory{}, ErrNotFound
		}
		return model.Inventory{}, fmt.Errorf("get inventory: %w", err)
	}
	inv.Available = inv.OnHand - inv.Reserved
	inv.IsLowStock = inv.Available <= inv.LowStockThreshold
	return inv, nil
}

// AdjustInventoryInput carries a manual stock adjustment.
type AdjustInventoryInput struct {
	ProductID string
	Delta     int
	Reason    string
	Note      string
}

// AdjustInventory applies a manual delta to on-hand stock and records the movement.
func (s *Store) AdjustInventory(ctx context.Context, in AdjustInventoryInput) (model.Inventory, error) {
	err := s.tx(ctx, func(tx txRunner) error {
		if _, err := tx.Exec(ctx,
			`INSERT INTO inventories (id, product_id) VALUES ($1, $2) ON CONFLICT (product_id) DO NOTHING`,
			newID(), in.ProductID); err != nil {
			return fmt.Errorf("ensure inventory: %w", err)
		}
		var onHand int
		if err := tx.QueryRow(ctx,
			`SELECT on_hand FROM inventories WHERE product_id = $1 FOR UPDATE`, in.ProductID).Scan(&onHand); err != nil {
			if isNoRows(err) {
				return ErrNotFound
			}
			return fmt.Errorf("lock inventory: %w", err)
		}
		balance := onHand + in.Delta
		if balance < 0 {
			return fmt.Errorf("cannot adjust stock below zero (on hand %d, delta %d)", onHand, in.Delta)
		}
		if _, err := tx.Exec(ctx,
			`UPDATE inventories SET on_hand = $2, updated_at = now() WHERE product_id = $1`,
			in.ProductID, balance); err != nil {
			return fmt.Errorf("update inventory: %w", err)
		}
		reason := in.Reason
		if reason == "" {
			reason = "manual"
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO stock_movements (id, product_id, delta, balance_after, reason, note)
			VALUES ($1,$2,$3,$4,$5,$6)`,
			newID(), in.ProductID, in.Delta, balance, reason, in.Note); err != nil {
			return fmt.Errorf("insert movement: %w", err)
		}
		return nil
	})
	if err != nil {
		return model.Inventory{}, err
	}
	return s.GetInventory(ctx, in.ProductID)
}

// ListMovements returns the stock movement ledger.
func (s *Store) ListMovements(ctx context.Context, limit int) (model.Page[model.Movement], error) {
	if limit <= 0 {
		limit = 50
	}
	var total int
	if err := s.db.QueryRow(ctx, `SELECT count(*) FROM stock_movements`).Scan(&total); err != nil {
		return model.Page[model.Movement]{}, fmt.Errorf("count movements: %w", err)
	}
	rows, err := s.db.Query(ctx, `
		SELECT m.id, m.product_id, p.sku, m.delta, m.balance_after, m.reason, m.note,
		       m.order_id::text, m.created_at
		FROM stock_movements m
		JOIN products p ON p.id = m.product_id
		ORDER BY m.created_at DESC
		LIMIT $1`, limit)
	if err != nil {
		return model.Page[model.Movement]{}, fmt.Errorf("list movements: %w", err)
	}
	defer rows.Close()

	items := []model.Movement{}
	for rows.Next() {
		var m model.Movement
		var orderID *string
		if err := rows.Scan(&m.ID, &m.ProductID, &m.SKU, &m.Delta, &m.BalanceAfter,
			&m.Reason, &m.Note, &orderID, &m.CreatedAt); err != nil {
			return model.Page[model.Movement]{}, fmt.Errorf("scan movement: %w", err)
		}
		m.OrderID = orderID
		items = append(items, m)
	}
	if err := rows.Err(); err != nil {
		return model.Page[model.Movement]{}, fmt.Errorf("rows movements: %w", err)
	}
	return model.Page[model.Movement]{Items: items, Total: total, Page: 1, PageSize: limit}, nil
}

// reserveStock moves units from on-hand into reserved for an order.
func reserveStock(ctx context.Context, tx txRunner, productID string, qty int, orderID string) error {
	if qty <= 0 {
		return nil
	}
	if _, err := tx.Exec(ctx,
		`INSERT INTO inventories (id, product_id) VALUES ($1, $2) ON CONFLICT (product_id) DO NOTHING`,
		newID(), productID); err != nil {
		return fmt.Errorf("ensure inventory: %w", err)
	}
	var onHand, reserved int
	if err := tx.QueryRow(ctx,
		`SELECT on_hand, reserved FROM inventories WHERE product_id = $1 FOR UPDATE`, productID,
	).Scan(&onHand, &reserved); err != nil {
		if isNoRows(err) {
			return ErrNotFound
		}
		return fmt.Errorf("lock inventory: %w", err)
	}
	available := onHand - reserved
	if available < qty {
		return fmt.Errorf("insufficient stock: %d available, %d requested", available, qty)
	}
	if _, err := tx.Exec(ctx,
		`UPDATE inventories SET reserved = $2, updated_at = now() WHERE product_id = $1`,
		productID, reserved+qty); err != nil {
		return fmt.Errorf("reserve stock: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO stock_movements (id, product_id, delta, balance_after, reason, note, order_id)
		VALUES ($1,$2,$3,$4,'reservation',$5,$6)`,
		newID(), productID, 0, onHand, "reserved "+fmt.Sprint(qty)+" unit(s)", nullString(orderID)); err != nil {
		return fmt.Errorf("insert reservation movement: %w", err)
	}
	return nil
}

// releaseStock returns reserved units back to available stock.
func releaseStock(ctx context.Context, tx txRunner, productID string, qty int, orderID string) error {
	if qty <= 0 {
		return nil
	}
	var onHand, reserved int
	if err := tx.QueryRow(ctx,
		`SELECT on_hand, reserved FROM inventories WHERE product_id = $1 FOR UPDATE`, productID,
	).Scan(&onHand, &reserved); err != nil {
		if isNoRows(err) {
			return ErrNotFound
		}
		return fmt.Errorf("lock inventory: %w", err)
	}
	release := qty
	if release > reserved {
		release = reserved
	}
	if _, err := tx.Exec(ctx,
		`UPDATE inventories SET reserved = $2, updated_at = now() WHERE product_id = $1`,
		productID, reserved-release); err != nil {
		return fmt.Errorf("release stock: %w", err)
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO stock_movements (id, product_id, delta, balance_after, reason, note, order_id)
		VALUES ($1,$2,$3,$4,'reservation',$5,$6)`,
		newID(), productID, 0, onHand, "released "+fmt.Sprint(release)+" unit(s)", nullString(orderID)); err != nil {
		return fmt.Errorf("insert release movement: %w", err)
	}
	return nil
}

// consumeReservedStock converts reserved units into shipped units, removing them from on-hand.
func consumeReservedStock(ctx context.Context, tx txRunner, orderID string) error {
	rows, err := tx.Query(ctx,
		`SELECT product_id, quantity FROM order_items WHERE order_id = $1 AND product_id IS NOT NULL`, orderID)
	if err != nil {
		return fmt.Errorf("load order items: %w", err)
	}
	type item struct {
		productID string
		qty       int
	}
	items := []item{}
	for rows.Next() {
		var it item
		if err := rows.Scan(&it.productID, &it.qty); err != nil {
			rows.Close()
			return fmt.Errorf("scan order item: %w", err)
		}
		items = append(items, it)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return fmt.Errorf("rows order items: %w", err)
	}

	for _, it := range items {
		var onHand, reserved int
		if err := tx.QueryRow(ctx,
			`SELECT on_hand, reserved FROM inventories WHERE product_id = $1 FOR UPDATE`, it.productID,
		).Scan(&onHand, &reserved); err != nil {
			if isNoRows(err) {
				return ErrNotFound
			}
			return fmt.Errorf("lock inventory: %w", err)
		}
		consume := it.qty
		if consume > reserved {
			consume = reserved
		}
		newOnHand := onHand - consume
		if newOnHand < 0 {
			newOnHand = 0
		}
		if _, err := tx.Exec(ctx,
			`UPDATE inventories SET on_hand = $2, reserved = $3, updated_at = now() WHERE product_id = $1`,
			it.productID, newOnHand, reserved-consume); err != nil {
			return fmt.Errorf("consume stock: %w", err)
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO stock_movements (id, product_id, delta, balance_after, reason, note, order_id)
			VALUES ($1,$2,$3,$4,'shipment',$5,$6)`,
			newID(), it.productID, -consume, newOnHand,
			fmt.Sprintf("shipped %d unit(s)", consume), nullString(orderID)); err != nil {
			return fmt.Errorf("insert shipment movement: %w", err)
		}
	}
	return nil
}

// releaseReservedStock releases every reservation held by an order.
func releaseReservedStock(ctx context.Context, tx txRunner, orderID string) error {
	rows, err := tx.Query(ctx,
		`SELECT product_id, quantity FROM order_items WHERE order_id = $1 AND product_id IS NOT NULL`, orderID)
	if err != nil {
		return fmt.Errorf("load order items: %w", err)
	}
	type item struct {
		productID string
		qty       int
	}
	items := []item{}
	for rows.Next() {
		var it item
		if err := rows.Scan(&it.productID, &it.qty); err != nil {
			rows.Close()
			return fmt.Errorf("scan order item: %w", err)
		}
		items = append(items, it)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return fmt.Errorf("rows order items: %w", err)
	}
	for _, it := range items {
		if err := releaseStock(ctx, tx, it.productID, it.qty, orderID); err != nil {
			return err
		}
	}
	return nil
}
