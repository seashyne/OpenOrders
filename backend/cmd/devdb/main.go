package main

// devdb starts a throwaway PostgreSQL instance for local development.
//
// It downloads the PostgreSQL binaries on first run and keeps the data in
// .devdata/pgdata so the database survives restarts between sessions.
// No Docker or root access is required.

import (
	"fmt"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	embeddedpostgres "github.com/fergusstrange/embedded-postgres"
)

func main() {
	root := projectRoot()
	port := uint32(5432)
	if v := os.Getenv("DEV_DB_PORT"); v != "" {
		fmt.Sscanf(v, "%d", &port)
	}

	devDir := filepath.Join(root, ".devdata")
	if err := os.MkdirAll(devDir, 0o755); err != nil {
		fail("create dev dir: %v", err)
	}

	cfg := embeddedpostgres.DefaultConfig().
		Version(embeddedpostgres.V16).
		Port(port).
		Database("openorders").
		Username("openorders").
		Password("openorders").
		Locale("C").
		Encoding("UTF8").
		RuntimePath(filepath.Join(devDir, "runtime")).
		CachePath(filepath.Join(devDir, "cache")).
		DataPath(filepath.Join(devDir, "pgdata")).
		BinariesPath(filepath.Join(devDir, "binaries")).
		StartTimeout(3 * time.Minute).
		Logger(os.Stdout)

	db := embeddedpostgres.NewDatabase(cfg)
	if err := db.Start(); err != nil {
		fail("start postgres: %v", err)
	}
	defer func() {
		if err := db.Stop(); err != nil {
			fmt.Printf("stop postgres: %v\n", err)
		}
	}()

	fmt.Printf("\npostgres ready on port %d\n", port)
	fmt.Printf("DATABASE_URL=postgres://openorders:openorders@localhost:%d/openorders?sslmode=disable\n\n", port)
	fmt.Println("press Ctrl+C to stop")

	sig := make(chan os.Signal, 1)
	signal.Notify(sig, os.Interrupt, syscall.SIGTERM)
	<-sig
	fmt.Println("\nstopping postgres")
}

// projectRoot walks up from the working directory to the backend module root.
func projectRoot() string {
	dir, err := os.Getwd()
	if err != nil {
		return "."
	}
	for i := 0; i < 6; i++ {
		if _, err := os.Stat(filepath.Join(dir, "go.mod")); err == nil {
			return dir
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			break
		}
		dir = parent
	}
	return dir
}

// fail prints an error and exits.
func fail(format string, args ...any) {
	fmt.Fprintf(os.Stderr, format+"\n", args...)
	os.Exit(1)
}
