package store

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"openorders/internal/model"
)

// OrderFilter narrows an order listing query.
type OrderFilter struct {
	Status            string
	ChannelID         string
	PaymentStatus     string
	FulfillmentStatus string
	Query             string
	From              *time.Time
	To                *time.Time
	Page              int
	PageSize          int
}

// ListOrders returns a page of orders matching the filter.
func (s *Store) ListOrders(ctx context.Context, f OrderFilter) (model.Page[model.Order], error) {
	where := []string{"1=1"}
	args := []any{}
	add := func(clause string, val any) {
		args = append(args, val)
		where = append(where, fmt.Sprintf(clause, len(args)))
	}
	if f.Status != "" {
		add("o.status = $%d", f.Status)
	}
	if f.ChannelID != "" {
		add("o.channel_id = $%d", f.ChannelID)
	}
	if f.PaymentStatus != "" {
		add("o.payment_status = $%d", f.PaymentStatus)
	}
	if f.FulfillmentStatus != "" {
		add("o.fulfillment_status = $%d", f.FulfillmentStatus)
	}
	if f.From != nil {
		add("o.ordered_at >= $%d", *f.From)
	}
	if f.To != nil {
		add("o.ordered_at <= $%d", *f.To)
	}
	if f.Query != "" {
		args = append(args, "%"+strings.ToLower(f.Query)+"%")
		where = append(where, fmt.Sprintf(
			"(lower(o.order_no) LIKE $%d OR lower(o.customer_name) LIKE $%d OR lower(o.external_order_id) LIKE $%d"+
				" OR EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND lower(oi.sku) LIKE $%d))",
			len(args), len(args), len(args), len(args)))
	}
	cond := strings.Join(where, " AND ")

	var total int
	if err := s.db.QueryRow(ctx, `SELECT count(*) FROM orders o WHERE `+cond, args...).Scan(&total); err != nil {
		return model.Page[model.Order]{}, fmt.Errorf("count orders: %w", err)
	}

	offset := (f.Page - 1) * f.PageSize
	qargs := append(append([]any{}, args...), f.PageSize, offset)
	rows, err := s.db.Query(ctx, `
		SELECT o.id, o.order_no, o.channel_id, c.code, c.name,
		       COALESCE(o.external_order_id,''), o.status, o.payment_status, o.fulfillment_status,
		       o.customer_name, o.customer_email, o.customer_phone, o.shipping_address,
		       o.subtotal, o.shipping_fee, o.discount, o.grand_total, o.currency, o.note, o.external_url,
		       o.ordered_at, o.created_at, o.updated_at
		FROM orders o
		JOIN channels c ON c.id = o.channel_id
		WHERE `+cond+`
		ORDER BY o.ordered_at DESC
		LIMIT $`+fmt.Sprint(len(args)+1)+` OFFSET $`+fmt.Sprint(len(args)+2), qargs...)
	if err != nil {
		return model.Page[model.Order]{}, fmt.Errorf("list orders: %w", err)
	}
	defer rows.Close()

	items := []model.Order{}
	ids := []string{}
	for rows.Next() {
		var o model.Order
		var addr []byte
		if err := rows.Scan(&o.ID, &o.OrderNo, &o.ChannelID, &o.ChannelCode, &o.ChannelName,
			&o.ExternalOrderID, &o.Status, &o.PaymentStatus, &o.FulfillmentStatus,
			&o.CustomerName, &o.CustomerEmail, &o.CustomerPhone, &addr,
			&o.Subtotal, &o.ShippingFee, &o.Discount, &o.GrandTotal, &o.Currency, &o.Note, &o.ExternalURL,
			&o.OrderedAt, &o.CreatedAt, &o.UpdatedAt); err != nil {
			return model.Page[model.Order]{}, fmt.Errorf("scan order: %w", err)
		}
		o.ShippingAddress = decodeJSON(addr)
		o.Items = []model.OrderItem{}
		items = append(items, o)
		ids = append(ids, o.ID)
	}
	if err := rows.Err(); err != nil {
		return model.Page[model.Order]{}, fmt.Errorf("rows orders: %w", err)
	}

	if len(ids) > 0 {
		byOrder, err := s.itemsForOrders(ctx, ids)
		if err != nil {
			return model.Page[model.Order]{}, err
		}
		for i := range items {
			if its, ok := byOrder[items[i].ID]; ok {
				items[i].Items = its
			}
		}
	}
	return model.Page[model.Order]{Items: items, Total: total, Page: f.Page, PageSize: f.PageSize}, nil
}

// itemsForOrders loads line items for a set of orders in one query.
func (s *Store) itemsForOrders(ctx context.Context, ids []string) (map[string][]model.OrderItem, error) {
	rows, err := s.db.Query(ctx, `
		SELECT id, order_id, COALESCE(product_id::text,''), sku, name, quantity, unit_price, discount, total
		FROM order_items
		WHERE order_id = ANY($1::uuid[])
		ORDER BY created_at`, ids)
	if err != nil {
		return nil, fmt.Errorf("load order items: %w", err)
	}
	defer rows.Close()

	out := map[string][]model.OrderItem{}
	for rows.Next() {
		var it model.OrderItem
		var orderID string
		if err := rows.Scan(&it.ID, &orderID, &it.ProductID, &it.SKU, &it.Name,
			&it.Quantity, &it.UnitPrice, &it.Discount, &it.Total); err != nil {
			return nil, fmt.Errorf("scan order item: %w", err)
		}
		out[orderID] = append(out[orderID], it)
	}
	return out, rows.Err()
}

// GetOrder loads one order with its items.
func (s *Store) GetOrder(ctx context.Context, id string) (model.Order, error) {
	var o model.Order
	var addr []byte
	err := s.db.QueryRow(ctx, `
		SELECT o.id, o.order_no, o.channel_id, c.code, c.name,
		       COALESCE(o.external_order_id,''), o.status, o.payment_status, o.fulfillment_status,
		       o.customer_name, o.customer_email, o.customer_phone, o.shipping_address,
		       o.subtotal, o.shipping_fee, o.discount, o.grand_total, o.currency, o.note, o.external_url,
		       o.ordered_at, o.created_at, o.updated_at
		FROM orders o
		JOIN channels c ON c.id = o.channel_id
		WHERE o.id = $1`, id,
	).Scan(&o.ID, &o.OrderNo, &o.ChannelID, &o.ChannelCode, &o.ChannelName,
		&o.ExternalOrderID, &o.Status, &o.PaymentStatus, &o.FulfillmentStatus,
		&o.CustomerName, &o.CustomerEmail, &o.CustomerPhone, &addr,
		&o.Subtotal, &o.ShippingFee, &o.Discount, &o.GrandTotal, &o.Currency, &o.Note, &o.ExternalURL,
		&o.OrderedAt, &o.CreatedAt, &o.UpdatedAt)
	if err != nil {
		if isNoRows(err) {
			return model.Order{}, ErrNotFound
		}
		return model.Order{}, fmt.Errorf("get order: %w", err)
	}
	o.ShippingAddress = decodeJSON(addr)
	o.Items = []model.OrderItem{}

	rows, err := s.db.Query(ctx, `
		SELECT id, COALESCE(product_id::text,''), sku, name, quantity, unit_price, discount, total
		FROM order_items WHERE order_id = $1 ORDER BY created_at`, id)
	if err != nil {
		return model.Order{}, fmt.Errorf("load order items: %w", err)
	}
	defer rows.Close()
	for rows.Next() {
		var it model.OrderItem
		if err := rows.Scan(&it.ID, &it.ProductID, &it.SKU, &it.Name,
			&it.Quantity, &it.UnitPrice, &it.Discount, &it.Total); err != nil {
			return model.Order{}, fmt.Errorf("scan order item: %w", err)
		}
		o.Items = append(o.Items, it)
	}
	return o, rows.Err()
}

// OrderItemInput is a requested order line.
type OrderItemInput struct {
	ProductID string
	SKU       string
	Name      string
	Quantity  int
	UnitPrice model.Money
	Discount  model.Money
}

// OrderExists reports whether an order exists, without loading its payload.
// It is a single indexed lookup, so it is cheap enough to run before a page
// streams its loading skeleton.
func (s *Store) OrderExists(ctx context.Context, id string) (bool, error) {
	var exists bool
	err := s.db.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM orders WHERE id = $1)`, id).Scan(&exists)
	if err != nil {
		return false, fmt.Errorf("order exists: %w", err)
	}
	return exists, nil
}

// CreateOrderInput carries the writable fields of a new order.
type CreateOrderInput struct {
	ChannelID       string
	ExternalOrderID string
	CustomerName    string
	CustomerEmail   string
	CustomerPhone   string
	ShippingAddress json.RawMessage
	Items           []OrderItemInput
	ShippingFee     model.Money
	Discount        model.Money
	Note            string
	OrderedAt       *time.Time
}

// CreateOrder inserts an order, its items, and reserves stock atomically.
func (s *Store) CreateOrder(ctx context.Context, in CreateOrderInput) (model.Order, error) {
	if len(in.Items) == 0 {
		return model.Order{}, fmt.Errorf("order must have at least one item")
	}

	var orderID string
	err := s.tx(ctx, func(tx txRunner) error {
		orderedAt := time.Now().UTC()
		if in.OrderedAt != nil {
			orderedAt = in.OrderedAt.UTC()
		}
		no, err := orderNo(ctx, tx, orderedAt)
		if err != nil {
			return err
		}
		orderID = newID()

		addr := in.ShippingAddress
		if len(addr) == 0 {
			addr = json.RawMessage(`{}`)
		}
		subtotal := model.Money(0)
		for _, it := range in.Items {
			subtotal += it.UnitPrice*model.Money(it.Quantity) - it.Discount
		}
		grand := subtotal + in.ShippingFee - in.Discount
		if grand < 0 {
			grand = 0
		}

		if _, err := tx.Exec(ctx, `
			INSERT INTO orders (id, order_no, channel_id, external_order_id, status, payment_status,
				fulfillment_status, customer_name, customer_email, customer_phone, shipping_address,
				subtotal, shipping_fee, discount, grand_total, currency, note, ordered_at)
			VALUES ($1,$2,$3,$4,'pending','unpaid','unfulfilled',$5,$6,$7,$8,$9,$10,$11,$12,'THB',$13,$14)`,
			orderID, no, in.ChannelID, nullString(in.ExternalOrderID),
			in.CustomerName, in.CustomerEmail, in.CustomerPhone, addr,
			subtotal, in.ShippingFee, in.Discount, grand, in.Note, orderedAt); err != nil {
			if isUniqueViolation(err) {
				return ErrConflict
			}
			return fmt.Errorf("insert order: %w", err)
		}

		for _, it := range in.Items {
			total := it.UnitPrice*model.Money(it.Quantity) - it.Discount
			var productID any
			if it.ProductID != "" {
				productID = it.ProductID
			}
			if _, err := tx.Exec(ctx, `
				INSERT INTO order_items (id, order_id, product_id, sku, name, quantity, unit_price, discount, total)
				VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
				newID(), orderID, productID, it.SKU, it.Name, it.Quantity, it.UnitPrice, it.Discount, total); err != nil {
				return fmt.Errorf("insert order item: %w", err)
			}
			if it.ProductID != "" {
				if err := reserveStock(ctx, tx, it.ProductID, it.Quantity, orderID); err != nil {
					return err
				}
			}
		}
		return nil
	})
	if err != nil {
		return model.Order{}, err
	}
	return s.GetOrder(ctx, orderID)
}

// txRunner is the executor interface used inside transactions.
type txRunner interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

// txStarter is implemented by stores backed by a pool that can open transactions.
type txStarter interface {
	InTx(ctx context.Context, fn func(pgx.Tx) error) error
}

// tx runs fn inside a transaction when the store has a pool, otherwise directly.
func (s *Store) tx(ctx context.Context, fn func(tx txRunner) error) error {
	if t, ok := s.db.(txStarter); ok {
		return t.InTx(ctx, func(pgxTx pgx.Tx) error { return fn(pgxTx) })
	}
	return fn(s.db)
}

// UpdateOrderInput carries partial order updates. Nil fields are left unchanged.
type UpdateOrderInput struct {
	Status            *string
	PaymentStatus     *string
	FulfillmentStatus *string
	CustomerName      *string
	CustomerEmail     *string
	CustomerPhone     *string
	ShippingAddress   *json.RawMessage
	ShippingFee       *model.Money
	Discount          *model.Money
	Note              *string
}

// UpdateOrder applies a partial update, recalculating totals and auditing changes.
func (s *Store) UpdateOrder(ctx context.Context, id string, in UpdateOrderInput) (model.Order, error) {
	err := s.tx(ctx, func(tx txRunner) error {
		current, err := getOrderTx(ctx, tx, id)
		if err != nil {
			return err
		}

		if in.Status != nil && *in.Status != current.Status {
			if !model.CanTransition(current.Status, *in.Status) {
				allowed := model.AllowedTransitions(current.Status)
				if len(allowed) == 0 {
					return fmt.Errorf("cannot change status from %q: it is a final state", current.Status)
				}
				return fmt.Errorf("cannot change status from %q to %q: allowed next states are %s",
					current.Status, *in.Status, strings.Join(allowed, ", "))
			}
		}

		sets := []string{"updated_at = now()"}
		args := []any{id}
		add := func(col string, val any) {
			args = append(args, val)
			sets = append(sets, fmt.Sprintf("%s = $%d", col, len(args)))
		}
		if in.Status != nil {
			add("status", *in.Status)
		}
		if in.PaymentStatus != nil {
			add("payment_status", *in.PaymentStatus)
		}
		if in.FulfillmentStatus != nil {
			add("fulfillment_status", *in.FulfillmentStatus)
		}
		if in.CustomerName != nil {
			add("customer_name", *in.CustomerName)
		}
		if in.CustomerEmail != nil {
			add("customer_email", *in.CustomerEmail)
		}
		if in.CustomerPhone != nil {
			add("customer_phone", *in.CustomerPhone)
		}
		if in.ShippingAddress != nil {
			addr := *in.ShippingAddress
			if len(addr) == 0 {
				addr = json.RawMessage(`{}`)
			}
			add("shipping_address", addr)
		}
		if in.Note != nil {
			add("note", *in.Note)
		}

		// Recompute totals when money fields change.
		if in.ShippingFee != nil || in.Discount != nil {
			shippingFee := current.ShippingFee
			if in.ShippingFee != nil {
				shippingFee = *in.ShippingFee
			}
			discount := current.Discount
			if in.Discount != nil {
				discount = *in.Discount
			}
			subtotal, err := subtotalTx(ctx, tx, id)
			if err != nil {
				return err
			}
			grand := subtotal + shippingFee - discount
			if grand < 0 {
				grand = 0
			}
			add("shipping_fee", shippingFee)
			add("discount", discount)
			add("subtotal", subtotal)
			add("grand_total", grand)
		}

		tag, err := tx.Exec(ctx, `UPDATE orders SET `+strings.Join(sets, ", ")+` WHERE id = $1`, args...)
		if err != nil {
			return fmt.Errorf("update order: %w", err)
		}
		if tag.RowsAffected() == 0 {
			return ErrNotFound
		}

		events := []struct {
			field string
			from  string
			to    string
		}{
			{"status", current.Status, ""},
			{"paymentStatus", current.PaymentStatus, ""},
			{"fulfillmentStatus", current.FulfillmentStatus, ""},
		}
		if in.Status != nil {
			events[0].to = *in.Status
		} else {
			events[0].to = current.Status
		}
		if in.PaymentStatus != nil {
			events[1].to = *in.PaymentStatus
		} else {
			events[1].to = current.PaymentStatus
		}
		if in.FulfillmentStatus != nil {
			events[2].to = *in.FulfillmentStatus
		} else {
			events[2].to = current.FulfillmentStatus
		}
		for _, e := range events {
			if e.from == e.to {
				continue
			}
			if _, err := tx.Exec(ctx, `
				INSERT INTO order_events (id, order_id, field, from_value, to_value)
				VALUES ($1,$2,$3,$4,$5)`, newID(), id, e.field, e.from, e.to); err != nil {
				return fmt.Errorf("insert order event: %w", err)
			}
		}

		// Shipping consumes the reserved stock: reserved units move out of on-hand.
		if in.Status != nil && *in.Status == model.StatusShipped && current.Status != model.StatusShipped {
			if err := consumeReservedStock(ctx, tx, id); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return model.Order{}, err
	}
	return s.GetOrder(ctx, id)
}

// CancelOrder cancels an order and releases reserved stock.
func (s *Store) CancelOrder(ctx context.Context, id string) (model.Order, error) {
	err := s.tx(ctx, func(tx txRunner) error {
		current, err := getOrderTx(ctx, tx, id)
		if err != nil {
			return err
		}
		if !model.CanTransition(current.Status, model.StatusCancelled) {
			return fmt.Errorf("cannot cancel an order in status %q", current.Status)
		}
		if _, err := tx.Exec(ctx,
			`UPDATE orders SET status = 'cancelled', fulfillment_status = 'unfulfilled', updated_at = now() WHERE id = $1`,
			id); err != nil {
			return fmt.Errorf("cancel order: %w", err)
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO order_events (id, order_id, field, from_value, to_value, note)
			VALUES ($1,$2,'status',$3,'cancelled','order cancelled')`,
			newID(), id, current.Status); err != nil {
			return fmt.Errorf("insert order event: %w", err)
		}
		return releaseReservedStock(ctx, tx, id)
	})
	if err != nil {
		return model.Order{}, err
	}
	return s.GetOrder(ctx, id)
}

// AddOrderItem appends a line item to an order and reserves the stock.
func (s *Store) AddOrderItem(ctx context.Context, orderID string, in OrderItemInput) (model.Order, error) {
	err := s.tx(ctx, func(tx txRunner) error {
		current, err := getOrderTx(ctx, tx, orderID)
		if err != nil {
			return err
		}
		if current.Status == model.StatusCancelled {
			return fmt.Errorf("cannot add items to a cancelled order")
		}
		total := in.UnitPrice*model.Money(in.Quantity) - in.Discount
		var productID any
		if in.ProductID != "" {
			productID = in.ProductID
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO order_items (id, order_id, product_id, sku, name, quantity, unit_price, discount, total)
			VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
			newID(), orderID, productID, in.SKU, in.Name, in.Quantity, in.UnitPrice, in.Discount, total); err != nil {
			return fmt.Errorf("insert order item: %w", err)
		}
		if in.ProductID != "" {
			if err := reserveStock(ctx, tx, in.ProductID, in.Quantity, orderID); err != nil {
				return err
			}
		}
		return recalcTotals(ctx, tx, orderID)
	})
	if err != nil {
		return model.Order{}, err
	}
	return s.GetOrder(ctx, orderID)
}

// RemoveOrderItem deletes a line item and recalculates the order totals.
func (s *Store) RemoveOrderItem(ctx context.Context, orderID, itemID string) (model.Order, error) {
	err := s.tx(ctx, func(tx txRunner) error {
		var productID *string
		var quantity int
		err := tx.QueryRow(ctx,
			`SELECT product_id, quantity FROM order_items WHERE id = $1 AND order_id = $2`,
			itemID, orderID).Scan(&productID, &quantity)
		if err != nil {
			if isNoRows(err) {
				return ErrNotFound
			}
			return fmt.Errorf("load order item: %w", err)
		}
		if _, err := tx.Exec(ctx, `DELETE FROM order_items WHERE id = $1`, itemID); err != nil {
			return fmt.Errorf("delete order item: %w", err)
		}
		if productID != nil {
			if err := releaseStock(ctx, tx, *productID, quantity, orderID); err != nil {
				return err
			}
		}
		return recalcTotals(ctx, tx, orderID)
	})
	if err != nil {
		return model.Order{}, err
	}
	return s.GetOrder(ctx, orderID)
}

// recalcTotals recomputes subtotal and grand total for an order.
func recalcTotals(ctx context.Context, tx txRunner, orderID string) error {
	subtotal, err := subtotalTx(ctx, tx, orderID)
	if err != nil {
		return err
	}
	var shippingFee, discount model.Money
	if err := tx.QueryRow(ctx,
		`SELECT shipping_fee, discount FROM orders WHERE id = $1`, orderID,
	).Scan(&shippingFee, &discount); err != nil {
		return fmt.Errorf("load order money: %w", err)
	}
	grand := subtotal + shippingFee - discount
	if grand < 0 {
		grand = 0
	}
	if _, err := tx.Exec(ctx,
		`UPDATE orders SET subtotal = $2, grand_total = $3, updated_at = now() WHERE id = $1`,
		orderID, subtotal, grand); err != nil {
		return fmt.Errorf("recalc totals: %w", err)
	}
	return nil
}

// subtotalTx sums the order line totals.
func subtotalTx(ctx context.Context, tx txRunner, orderID string) (model.Money, error) {
	var subtotal model.Money
	err := tx.QueryRow(ctx, `SELECT COALESCE(SUM(total), 0) FROM order_items WHERE order_id = $1`, orderID).Scan(&subtotal)
	if err != nil {
		return 0, fmt.Errorf("sum items: %w", err)
	}
	return subtotal, nil
}

// getOrderTx loads an order inside a transaction.
func getOrderTx(ctx context.Context, tx txRunner, id string) (model.Order, error) {
	var o model.Order
	err := tx.QueryRow(ctx, `
		SELECT id, order_no, channel_id, status, payment_status, fulfillment_status,
		       customer_name, customer_email, customer_phone, shipping_address,
		       subtotal, shipping_fee, discount, grand_total, currency, note, ordered_at
		FROM orders WHERE id = $1`, id,
	).Scan(&o.ID, &o.OrderNo, &o.ChannelID, &o.Status, &o.PaymentStatus, &o.FulfillmentStatus,
		&o.CustomerName, &o.CustomerEmail, &o.CustomerPhone, &o.ShippingAddress,
		&o.Subtotal, &o.ShippingFee, &o.Discount, &o.GrandTotal, &o.Currency, &o.Note, &o.OrderedAt)
	if err != nil {
		if isNoRows(err) {
			return model.Order{}, ErrNotFound
		}
		return model.Order{}, fmt.Errorf("get order tx: %w", err)
	}
	return o, nil
}

// ListOrderEvents returns the audit trail for an order.
func (s *Store) ListOrderEvents(ctx context.Context, orderID string) ([]model.OrderEvent, error) {
	rows, err := s.db.Query(ctx, `
		SELECT id, field, from_value, to_value, note, created_at
		FROM order_events WHERE order_id = $1 ORDER BY created_at DESC`, orderID)
	if err != nil {
		return nil, fmt.Errorf("list order events: %w", err)
	}
	defer rows.Close()

	items := []model.OrderEvent{}
	for rows.Next() {
		var e model.OrderEvent
		if err := rows.Scan(&e.ID, &e.Field, &e.FromValue, &e.ToValue, &e.Note, &e.CreatedAt); err != nil {
			return nil, fmt.Errorf("scan order event: %w", err)
		}
		items = append(items, e)
	}
	return items, rows.Err()
}
