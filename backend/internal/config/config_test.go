package config

import (
	"net/url"
	"testing"
)

func setRequiredEnvironment(t *testing.T) {
	t.Helper()
	t.Setenv("POSTGRES_USER", "video user")
	t.Setenv("POSTGRES_PASSWORD", "p@ss/word")
	t.Setenv("POSTGRES_DB", "seethrough")
	t.Setenv("JWT_SECRET", "this-is-a-long-random-local-secret-value")
	t.Setenv("HTTP_PORT", "8081")
	t.Setenv("JWT_ACCESS_TTL", "20m")
	t.Setenv("CORS_ALLOWED_ORIGINS", "http://localhost:5173, http://127.0.0.1:5173")
}

func TestLoadBuildsEscapedDatabaseURL(t *testing.T) {
	setRequiredEnvironment(t)
	config, err := Load()
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	parsed, err := url.Parse(config.DatabaseURL)
	if err != nil {
		t.Fatalf("parse database URL: %v", err)
	}
	if got := parsed.User.Username(); got != "video user" {
		t.Fatalf("database username = %q, want %q", got, "video user")
	}
	if got, _ := parsed.User.Password(); got != "p@ss/word" {
		t.Fatalf("database password = %q, want %q", got, "p@ss/word")
	}
	if config.HTTPAddr != ":8081" || config.AccessTokenLifetime.String() != "20m0s" {
		t.Fatalf("unexpected HTTP or token settings: %+v", config)
	}
	if len(config.AllowedOrigins) != 2 {
		t.Fatalf("got %d allowed origins, want 2", len(config.AllowedOrigins))
	}
}

func TestLoadRejectsShortJWTSecret(t *testing.T) {
	setRequiredEnvironment(t)
	t.Setenv("JWT_SECRET", "too-short")
	if _, err := Load(); err == nil {
		t.Fatal("Load() accepted a short JWT secret")
	}
}
