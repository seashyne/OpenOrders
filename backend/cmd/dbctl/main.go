package main

// dbctl provides small administrative helpers for the local OpenOrders database.
//
// Usage:
//	go run ./cmd/dbctl reset    -- drop and recreate the public schema
//	go run ./cmd/dbctl truncate -- delete all data but keep the schema
//	go run ./cmd/dbctl stats    -- print row counts per table

import (
	"context"
	"fmt"
	"os"
	"strings"
	"time"

	"openorders/internal/config"
	"openorders/internal/db"
)

// tables lists every application table, ordered for safe truncation.
var tables = []string{
	"order_events",
	"stock_movements",
	"order_items",
	"orders",
	"order_counters",
	"channel_listings",
	"inventories",
	"products",
	"customers",
	"sync_logs",
	"channels",
}

func main() {
	if len(os.Args) < 2 {
		usage()
	}
	cfg := config.Load()
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	pool, err := db.Connect(ctx, cfg.DatabaseURL)
	if err != nil {
		fmt.Fprintf(os.Stderr, "connect: %v\n", err)
		os.Exit(1)
	}
	defer pool.Close()

	switch os.Args[1] {
	case "reset":
		err = reset(ctx, pool)
	case "truncate":
		err = truncate(ctx, pool)
	case "stats":
		err = stats(ctx, pool)
	default:
		usage()
	}
	if err != nil {
		fmt.Fprintf(os.Stderr, "%s: %v\n", os.Args[1], err)
		os.Exit(1)
	}
}

// reset drops and recreates the public schema.
func reset(ctx context.Context, pool *db.Pool) error {
	if _, err := pool.Exec(ctx, `DROP SCHEMA public CASCADE; CREATE SCHEMA public;`); err != nil {
		return err
	}
	fmt.Println("schema reset")
	return nil
}

// truncate removes all rows while keeping the schema in place.
func truncate(ctx context.Context, pool *db.Pool) error {
	stmt := "TRUNCATE TABLE " + strings.Join(tables, ", ") + " RESTART IDENTITY CASCADE"
	if _, err := pool.Exec(ctx, stmt); err != nil {
		return err
	}
	fmt.Printf("truncated %d tables\n", len(tables))
	return nil
}

// stats prints the row count of every table.
func stats(ctx context.Context, pool *db.Pool) error {
	for _, t := range tables {
		var count int
		if err := pool.QueryRow(ctx, "SELECT count(*) FROM "+t).Scan(&count); err != nil {
			if strings.Contains(err.Error(), "does not exist") {
				continue
			}
			return err
		}
		fmt.Printf("%-20s %d\n", t, count)
	}
	return nil
}

// usage prints the available commands.
func usage() {
	fmt.Fprintln(os.Stderr, "usage: dbctl <reset|truncate|stats>")
	os.Exit(2)
}
