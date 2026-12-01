package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"

	"openorders/internal/model"
)

// isNoRows reports whether err indicates no rows were returned.
func isNoRows(err error) bool {
	return errors.Is(err, pgx.ErrNoRows)
}

// ProductFilter narrows a product listing query.
type ProductFilter struct {
	Query    string
	Category string
	Status   string
	Page     int
	PageSize int
}

// ListProducts returns a page of products matching the filter.
func (s *Store) ListProducts(ctx context.Context, f ProductFilter) (model.Page[model.Product], error) {
	where := []string{"1=1"}
	args := []any{}
	add := func(clause string, val any) {
		args = append(args, val)
		where = append(where, fmt.Sprintf(clause, len(args)))
	}
	if f.Query != "" {
		args = append(args, "%"+strings.ToLower(f.Query)+"%")
		where = append(where, fmt.Sprintf("(lower(sku) LIKE $%d OR lower(name) LIKE $%d)", len(args), len(args)))
	}
	if f.Category != "" {
		add("category = $%d", f.Category)
	}
	if f.Status != "" {
		add("status = $%d", f.Status)
	}
	cond := strings.Join(where, " AND ")

	var total int
	if err := s.db.QueryRow(ctx, `SELECT count(*) FROM products WHERE `+cond, args...).Scan(&total); err != nil {
		return model.Page[model.Product]{}, fmt.Errorf("count products: %w", err)
	}

	offset := (f.Page - 1) * f.PageSize
	qargs := append(append([]any{}, args...), f.PageSize, offset)
	rows, err := s.db.Query(ctx, `
		SELECT id, sku, name, description, category, brand, price, cost, status,
		       images, attributes, created_at, updated_at
		FROM products WHERE `+cond+`
		ORDER BY created_at DESC
		LIMIT $`+fmt.Sprint(len(args)+1)+` OFFSET $`+fmt.Sprint(len(args)+2), qargs...)
	if err != nil {
		return model.Page[model.Product]{}, fmt.Errorf("list products: %w", err)
	}
	defer rows.Close()

	items := []model.Product{}
	for rows.Next() {
		var p model.Product
		var images, attrs []byte
		if err := rows.Scan(&p.ID, &p.SKU, &p.Name, &p.Description, &p.Category, &p.Brand,
			&p.Price, &p.Cost, &p.Status, &images, &attrs, &p.CreatedAt, &p.UpdatedAt); err != nil {
			return model.Page[model.Product]{}, fmt.Errorf("scan product: %w", err)
		}
		p.Images = decodeStrings(images)
		p.Attributes = decodeJSON(attrs)
		items = append(items, p)
	}
	if err := rows.Err(); err != nil {
		return model.Page[model.Product]{}, fmt.Errorf("rows products: %w", err)
	}
	return model.Page[model.Product]{Items: items, Total: total, Page: f.Page, PageSize: f.PageSize}, nil
}

// decodeStrings converts a JSON array column to a string slice.
func decodeStrings(raw []byte) []string {
	out := []string{}
	if len(raw) == 0 {
		return out
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		return []string{}
	}
	return out
}

// decodeJSON normalizes a JSON object column.
func decodeJSON(raw []byte) json.RawMessage {
	if len(raw) == 0 {
		return json.RawMessage(`{}`)
	}
	return json.RawMessage(raw)
}

// GetProduct loads a single product by id.
func (s *Store) GetProduct(ctx context.Context, id string) (model.Product, error) {
	var p model.Product
	var images, attrs []byte
	err := s.db.QueryRow(ctx, `
		SELECT id, sku, name, description, category, brand, price, cost, status,
		       images, attributes, created_at, updated_at
		FROM products WHERE id = $1`, id,
	).Scan(&p.ID, &p.SKU, &p.Name, &p.Description, &p.Category, &p.Brand,
		&p.Price, &p.Cost, &p.Status, &images, &attrs, &p.CreatedAt, &p.UpdatedAt)
	if err != nil {
		if isNoRows(err) {
			return model.Product{}, ErrNotFound
		}
		return model.Product{}, fmt.Errorf("get product: %w", err)
	}
	p.Images = decodeStrings(images)
	p.Attributes = decodeJSON(attrs)
	return p, nil
}

// ProductExists reports whether a product exists, without loading its payload.
// It is a single indexed lookup, so it is cheap enough to run before a page
// streams its loading skeleton.
func (s *Store) ProductExists(ctx context.Context, id string) (bool, error) {
	var exists bool
	err := s.db.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM products WHERE id = $1)`, id).Scan(&exists)
	if err != nil {
		return false, fmt.Errorf("product exists: %w", err)
	}
	return exists, nil
}

// CreateProductInput carries the writable fields of a product.
type CreateProductInput struct {
	SKU         string
	Name        string
	Description string
	Category    string
	Brand       string
	Price       model.Money
	Cost        model.Money
	Status      string
	Images      []string
	Attributes  json.RawMessage
}

// CreateProduct inserts a product plus its zeroed inventory record.
func (s *Store) CreateProduct(ctx context.Context, in CreateProductInput) (model.Product, error) {
	id := newID()
	images, err := json.Marshal(orEmptyStrings(in.Images))
	if err != nil {
		return model.Product{}, fmt.Errorf("marshal images: %w", err)
	}
	attrs := in.Attributes
	if len(attrs) == 0 {
		attrs = json.RawMessage(`{}`)
	}
	if _, err := s.db.Exec(ctx, `
		INSERT INTO products (id, sku, name, description, category, brand, price, cost, status, images, attributes)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
		id, in.SKU, in.Name, in.Description, in.Category, in.Brand, in.Price, in.Cost,
		in.Status, images, attrs); err != nil {
		if isUniqueViolation(err) {
			return model.Product{}, ErrConflict
		}
		return model.Product{}, fmt.Errorf("insert product: %w", err)
	}
	if _, err := s.db.Exec(ctx,
		`INSERT INTO inventories (id, product_id) VALUES ($1, $2) ON CONFLICT (product_id) DO NOTHING`,
		newID(), id); err != nil {
		return model.Product{}, fmt.Errorf("insert inventory: %w", err)
	}
	return s.GetProduct(ctx, id)
}

// orEmptyStrings guarantees a non-nil slice for JSON encoding.
func orEmptyStrings(in []string) []string {
	if in == nil {
		return []string{}
	}
	return in
}

// UpdateProductInput carries partial product updates. Nil fields are left unchanged.
type UpdateProductInput struct {
	Name        *string
	Description *string
	Category    *string
	Brand       *string
	Price       *model.Money
	Cost        *model.Money
	Status      *string
	Images      *[]string
	Attributes  *json.RawMessage
}

// UpdateProduct applies a partial update and returns the refreshed product.
func (s *Store) UpdateProduct(ctx context.Context, id string, in UpdateProductInput) (model.Product, error) {
	sets := []string{"updated_at = now()"}
	args := []any{id}
	add := func(col string, val any) {
		args = append(args, val)
		sets = append(sets, fmt.Sprintf("%s = $%d", col, len(args)))
	}
	if in.Name != nil {
		add("name", *in.Name)
	}
	if in.Description != nil {
		add("description", *in.Description)
	}
	if in.Category != nil {
		add("category", *in.Category)
	}
	if in.Brand != nil {
		add("brand", *in.Brand)
	}
	if in.Price != nil {
		add("price", *in.Price)
	}
	if in.Cost != nil {
		add("cost", *in.Cost)
	}
	if in.Status != nil {
		add("status", *in.Status)
	}
	if in.Images != nil {
		images, err := json.Marshal(orEmptyStrings(*in.Images))
		if err != nil {
			return model.Product{}, fmt.Errorf("marshal images: %w", err)
		}
		add("images", images)
	}
	if in.Attributes != nil {
		attrs := *in.Attributes
		if len(attrs) == 0 {
			attrs = json.RawMessage(`{}`)
		}
		add("attributes", attrs)
	}

	tag, err := s.db.Exec(ctx, `UPDATE products SET `+strings.Join(sets, ", ")+` WHERE id = $1`, args...)
	if err != nil {
		return model.Product{}, fmt.Errorf("update product: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return model.Product{}, ErrNotFound
	}
	return s.GetProduct(ctx, id)
}

// DeleteProduct removes a product and its dependent rows.
func (s *Store) DeleteProduct(ctx context.Context, id string) error {
	tag, err := s.db.Exec(ctx, `DELETE FROM products WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("delete product: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// ListListings returns the channel listings for a product.
func (s *Store) ListListings(ctx context.Context, productID string) ([]model.Listing, error) {
	rows, err := s.db.Query(ctx, `
		SELECT l.id, l.channel_id, c.code, l.product_id,
		       COALESCE(l.external_product_id,''), COALESCE(l.external_sku,''),
		       l.price, l.status, l.last_synced_at
		FROM channel_listings l
		JOIN channels c ON c.id = l.channel_id
		WHERE l.product_id = $1
		ORDER BY c.name`, productID)
	if err != nil {
		return nil, fmt.Errorf("list listings: %w", err)
	}
	defer rows.Close()

	items := []model.Listing{}
	for rows.Next() {
		var l model.Listing
		if err := rows.Scan(&l.ID, &l.ChannelID, &l.ChannelCode, &l.ProductID,
			&l.ExternalProductID, &l.ExternalSKU, &l.Price, &l.Status, &l.LastSyncedAt); err != nil {
			return nil, fmt.Errorf("scan listing: %w", err)
		}
		items = append(items, l)
	}
	return items, rows.Err()
}

// UpsertListing creates or refreshes a channel listing for a product.
func (s *Store) UpsertListing(ctx context.Context, channelID, productID, externalProductID, externalSKU string, price model.Money) error {
	_, err := s.db.Exec(ctx, `
		INSERT INTO channel_listings (id, channel_id, product_id, external_product_id, external_sku, price, last_synced_at)
		VALUES ($1,$2,$3,$4,$5,$6, now())
		ON CONFLICT (channel_id, product_id) DO UPDATE
		SET external_product_id = EXCLUDED.external_product_id,
		    external_sku = EXCLUDED.external_sku,
		    price = EXCLUDED.price,
		    last_synced_at = now(),
		    updated_at = now()`,
		newID(), channelID, productID, nullString(externalProductID), nullString(externalSKU), price)
	if err != nil {
		return fmt.Errorf("upsert listing: %w", err)
	}
	return nil
}
