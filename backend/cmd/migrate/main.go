package main

import (
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/url"
	"os"

	"github.com/golang-migrate/migrate/v4"
	_ "github.com/golang-migrate/migrate/v4/database/postgres"
	_ "github.com/golang-migrate/migrate/v4/source/file"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	if err := run(os.Args[1:]); err != nil {
		logger.Error("run migrations", "error", err)
		os.Exit(1)
	}
}

func run(args []string) error {
	action := "up"
	if len(args) > 1 {
		return fmt.Errorf("usage: go run ./cmd/migrate [up|down]")
	}
	if len(args) == 1 {
		action = args[0]
	}
	if action != "up" && action != "down" {
		return fmt.Errorf("unknown migration action %q; use up or down", action)
	}

	databaseURL, err := postgresURL()
	if err != nil {
		return err
	}

	migration, err := migrate.New("file://migrations", databaseURL)
	if err != nil {
		return fmt.Errorf("initialize migration runner: %w", err)
	}
	defer func() {
		sourceErr, databaseErr := migration.Close()
		if sourceErr != nil {
			slog.Error("close migration source", "error", sourceErr)
		}
		if databaseErr != nil {
			slog.Error("close migration database", "error", databaseErr)
		}
	}()

	if action == "down" {
		err = migration.Down()
	} else {
		err = migration.Up()
	}
	if errors.Is(err, migrate.ErrNoChange) || (action == "down" && errors.Is(err, migrate.ErrNilVersion)) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("%s migrations: %w", action, err)
	}
	return nil
}

func postgresURL() (string, error) {
	host := envOr("POSTGRES_HOST", "127.0.0.1")
	port := envOr("POSTGRES_PORT", "5432")
	user := os.Getenv("POSTGRES_USER")
	password := os.Getenv("POSTGRES_PASSWORD")
	database := os.Getenv("POSTGRES_DB")
	if user == "" || password == "" || database == "" {
		return "", fmt.Errorf("POSTGRES_USER, POSTGRES_PASSWORD, and POSTGRES_DB must be set")
	}

	sslMode := envOr("POSTGRES_SSLMODE", "disable")
	query := url.Values{"sslmode": []string{sslMode}}
	connectionURL := url.URL{
		Scheme:   "postgres",
		User:     url.UserPassword(user, password),
		Host:     net.JoinHostPort(host, port),
		Path:     "/" + database,
		RawQuery: query.Encode(),
	}
	return connectionURL.String(), nil
}

func envOr(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}
