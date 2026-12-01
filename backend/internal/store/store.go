package store

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"openorders/internal/db"
)

// ErrNotFound is returned when a requested record does not exist.
var ErrNotFound = errors.New("not found")

// ErrConflict is returned on unique constraint violations.
var ErrConflict = errors.New("conflict")

// ErrNoTransaction is returned when a transaction is required but the store has no pool.
var ErrNoTransaction = errors.New("transaction not supported")

// Store is the data access layer for OpenOrders.
type Store struct {
	db   DBTX
	pool *db.Pool
}

// DBTX is the subset of pgx used by the store, allowing tx or pool execution.
type DBTX interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

// New creates a store over the given executor.
func New(db DBTX) *Store { return &Store{db: db} }

// NewWithPool creates a store backed by a connection pool, enabling transactions.
func NewWithPool(pool *db.Pool) *Store { return &Store{db: pool, pool: pool} }

// InTx runs fn inside a database transaction, rolling back if fn returns an error.
func (s *Store) InTx(ctx context.Context, fn func(pgx.Tx) error) error {
	if s.pool == nil {
		return ErrNoTransaction
	}
	return db.InTx(ctx, s.pool, fn)
}

// isUniqueViolation reports whether err is a Postgres unique violation.
func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		return pgErr.Code == "23505"
	}
	return false
}

// nullString converts an optional string to a nullable value.
func nullString(s string) any {
	if s == "" {
		return nil
	}
	return s
}

// uuidPtr converts a uuid string to a pointer for nullable columns.
func uuidPtr(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

// newID returns a fresh UUID string.
func newID() string { return uuid.NewString() }

// orderNo generates a human-readable sequential order number for a given day.
func orderNo(ctx context.Context, db DBTX, at time.Time) (string, error) {
	day := at.UTC().Format("2006-01-02")
	var count int
	err := db.QueryRow(ctx, `
		INSERT INTO order_counters (day, count) VALUES ($1, 1)
		ON CONFLICT (day) DO UPDATE SET count = order_counters.count + 1
		RETURNING count`, day).Scan(&count)
	if err != nil {
		return "", fmt.Errorf("order counter: %w", err)
	}
	return fmt.Sprintf("SO-%s-%06d", day, count), nil
}
