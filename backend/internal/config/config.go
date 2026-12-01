package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
)

// Config holds runtime configuration resolved from environment variables.
type Config struct {
	Port        string
	DatabaseURL string
	SeedOnStart bool
}

func Load() Config {
	cfg := Config{
		Port:        env("PORT", "8080"),
		DatabaseURL: env("DATABASE_URL", "postgres://openorders:openorders@localhost:5432/openorders?sslmode=disable"),
		SeedOnStart: envBool("SEED_ON_START", false),
	}
	return cfg
}

// Addr returns the listen address for the HTTP server.
func (c Config) Addr() string {
	return ":" + c.Port
}

func env(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func envBool(key string, fallback bool) bool {
	v := strings.TrimSpace(os.Getenv(key))
	if v == "" {
		return fallback
	}
	b, err := strconv.ParseBool(v)
	if err != nil {
		return fallback
	}
	return b
}

// Redacted returns a connection string safe to print in logs.
func (c Config) Redacted() string {
	if i := strings.Index(c.DatabaseURL, "://"); i >= 0 {
		rest := c.DatabaseURL[i+3:]
		if at := strings.Index(rest, "@"); at >= 0 {
			host := rest[at+1:]
			return fmt.Sprintf("%s://***@%s", c.DatabaseURL[:i], host)
		}
	}
	return "***"
}
