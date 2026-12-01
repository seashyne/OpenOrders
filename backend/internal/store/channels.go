package store

import (
	"context"
	"fmt"
	"strings"

	"openorders/internal/model"
)

// ChannelFilter narrows a channel listing query.
type ChannelFilter struct {
	Status   string
	Platform string
	Query    string
	Page     int
	PageSize int
}

// ListChannels returns a page of channels matching the filter.
func (s *Store) ListChannels(ctx context.Context, f ChannelFilter) (model.Page[model.Channel], error) {
	where := []string{"1=1"}
	args := []any{}
	add := func(clause string, val any) {
		args = append(args, val)
		where = append(where, fmt.Sprintf(clause, len(args)))
	}
	if f.Status != "" {
		add("status = $%d", f.Status)
	}
	if f.Platform != "" {
		add("platform = $%d", f.Platform)
	}
	if f.Query != "" {
		args = append(args, "%"+strings.ToLower(f.Query)+"%")
		where = append(where, fmt.Sprintf("(lower(name) LIKE $%d OR lower(code) LIKE $%d)", len(args), len(args)))
	}
	cond := strings.Join(where, " AND ")

	var total int
	if err := s.db.QueryRow(ctx, `SELECT count(*) FROM channels WHERE `+cond, args...).Scan(&total); err != nil {
		return model.Page[model.Channel]{}, fmt.Errorf("count channels: %w", err)
	}

	offset := (f.Page - 1) * f.PageSize
	qargs := append(append([]any{}, args...), f.PageSize, offset)
	rows, err := s.db.Query(ctx, `
		SELECT id, code, name, platform, status, currency, auto_sync,
		       COALESCE(external_shop_id,''), last_sync_at, created_at, updated_at
		FROM channels WHERE `+cond+`
		ORDER BY created_at DESC
		LIMIT $`+fmt.Sprint(len(args)+1)+` OFFSET $`+fmt.Sprint(len(args)+2), qargs...)
	if err != nil {
		return model.Page[model.Channel]{}, fmt.Errorf("list channels: %w", err)
	}
	defer rows.Close()

	items := []model.Channel{}
	for rows.Next() {
		var c model.Channel
		if err := rows.Scan(&c.ID, &c.Code, &c.Name, &c.Platform, &c.Status, &c.Currency,
			&c.AutoSync, &c.ExternalShopID, &c.LastSyncAt, &c.CreatedAt, &c.UpdatedAt); err != nil {
			return model.Page[model.Channel]{}, fmt.Errorf("scan channel: %w", err)
		}
		items = append(items, c)
	}
	if err := rows.Err(); err != nil {
		return model.Page[model.Channel]{}, fmt.Errorf("rows channels: %w", err)
	}
	return model.Page[model.Channel]{Items: items, Total: total, Page: f.Page, PageSize: f.PageSize}, nil
}

// GetChannel loads a single channel by id.
func (s *Store) GetChannel(ctx context.Context, id string) (model.Channel, error) {
	var c model.Channel
	err := s.db.QueryRow(ctx, `
		SELECT id, code, name, platform, status, currency, auto_sync,
		       COALESCE(external_shop_id,''), last_sync_at, created_at, updated_at
		FROM channels WHERE id = $1`, id,
	).Scan(&c.ID, &c.Code, &c.Name, &c.Platform, &c.Status, &c.Currency,
		&c.AutoSync, &c.ExternalShopID, &c.LastSyncAt, &c.CreatedAt, &c.UpdatedAt)
	if err != nil {
		if isNoRows(err) {
			return model.Channel{}, ErrNotFound
		}
		return model.Channel{}, fmt.Errorf("get channel: %w", err)
	}
	return c, nil
}

// CreateChannelInput carries the writable fields of a channel.
type CreateChannelInput struct {
	Code           string
	Name           string
	Platform       string
	Status         string
	Currency       string
	AutoSync       bool
	ExternalShopID string
}

// CreateChannel inserts a new channel.
func (s *Store) CreateChannel(ctx context.Context, in CreateChannelInput) (model.Channel, error) {
	id := newID()
	_, err := s.db.Exec(ctx, `
		INSERT INTO channels (id, code, name, platform, status, currency, auto_sync, external_shop_id)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
		id, in.Code, in.Name, in.Platform, in.Status, in.Currency, in.AutoSync, nullString(in.ExternalShopID))
	if err != nil {
		if isUniqueViolation(err) {
			return model.Channel{}, ErrConflict
		}
		return model.Channel{}, fmt.Errorf("insert channel: %w", err)
	}
	return s.GetChannel(ctx, id)
}

// UpdateChannelInput carries partial channel updates. Nil fields are left unchanged.
type UpdateChannelInput struct {
	Name           *string
	Platform       *string
	Status         *string
	Currency       *string
	AutoSync       *bool
	ExternalShopID *string
}

// UpdateChannel applies a partial update and returns the refreshed channel.
func (s *Store) UpdateChannel(ctx context.Context, id string, in UpdateChannelInput) (model.Channel, error) {
	sets := []string{"updated_at = now()"}
	args := []any{id}
	add := func(col string, val any) {
		args = append(args, val)
		sets = append(sets, fmt.Sprintf("%s = $%d", col, len(args)))
	}
	if in.Name != nil {
		add("name", *in.Name)
	}
	if in.Platform != nil {
		add("platform", *in.Platform)
	}
	if in.Status != nil {
		add("status", *in.Status)
	}
	if in.Currency != nil {
		add("currency", *in.Currency)
	}
	if in.AutoSync != nil {
		add("auto_sync", *in.AutoSync)
	}
	if in.ExternalShopID != nil {
		add("external_shop_id", nullString(*in.ExternalShopID))
	}

	tag, err := s.db.Exec(ctx, `UPDATE channels SET `+strings.Join(sets, ", ")+` WHERE id = $1`, args...)
	if err != nil {
		return model.Channel{}, fmt.Errorf("update channel: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return model.Channel{}, ErrNotFound
	}
	return s.GetChannel(ctx, id)
}

// DeleteChannel removes a channel and its dependent rows.
func (s *Store) DeleteChannel(ctx context.Context, id string) error {
	tag, err := s.db.Exec(ctx, `DELETE FROM channels WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("delete channel: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// MarkChannelSynced updates the channel sync timestamp and status.
func (s *Store) MarkChannelSynced(ctx context.Context, id, status string) error {
	_, err := s.db.Exec(ctx,
		`UPDATE channels SET last_sync_at = now(), updated_at = now(), status = $2 WHERE id = $1`, id, status)
	if err != nil {
		return fmt.Errorf("mark channel synced: %w", err)
	}
	return nil
}
