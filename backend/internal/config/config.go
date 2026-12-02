package config

import (
	"fmt"
	"net"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

const minimumJWTSecretBytes = 32

// Config contains validated settings for the API process.
type Config struct {
	HTTPAddr            string
	DatabaseURL         string
	JWTSecret           []byte
	AccessTokenLifetime time.Duration
	AllowedOrigins      []string
}

// Load reads the process environment and validates the API settings.
func Load() (Config, error) {
	host := envOr("POSTGRES_HOST", "127.0.0.1")
	port := envOr("POSTGRES_PORT", "5432")
	user := os.Getenv("POSTGRES_USER")
	password := os.Getenv("POSTGRES_PASSWORD")
	database := os.Getenv("POSTGRES_DB")
	if user == "" || password == "" || database == "" {
		return Config{}, fmt.Errorf("POSTGRES_USER, POSTGRES_PASSWORD, and POSTGRES_DB must be set")
	}

	sslMode := envOr("POSTGRES_SSLMODE", "disable")
	databaseURL := url.URL{
		Scheme:   "postgres",
		User:     url.UserPassword(user, password),
		Host:     net.JoinHostPort(host, port),
		Path:     "/" + database,
		RawQuery: url.Values{"sslmode": []string{sslMode}}.Encode(),
	}

	portNumber, err := strconv.Atoi(envOr("HTTP_PORT", "8080"))
	if err != nil || portNumber < 1 || portNumber > 65535 {
		return Config{}, fmt.Errorf("HTTP_PORT must be a number between 1 and 65535")
	}

	secret := os.Getenv("JWT_SECRET")
	if len(secret) < minimumJWTSecretBytes {
		return Config{}, fmt.Errorf("JWT_SECRET must be at least %d bytes", minimumJWTSecretBytes)
	}

	tokenLifetime, err := time.ParseDuration(envOr("JWT_ACCESS_TTL", "15m"))
	if err != nil || tokenLifetime <= 0 || tokenLifetime > 24*time.Hour {
		return Config{}, fmt.Errorf("JWT_ACCESS_TTL must be a duration greater than zero and at most 24h")
	}

	origins := splitOrigins(envOr("CORS_ALLOWED_ORIGINS", "http://127.0.0.1:5173,http://localhost:5173"))
	if len(origins) == 0 {
		return Config{}, fmt.Errorf("CORS_ALLOWED_ORIGINS must contain at least one origin")
	}

	return Config{
		HTTPAddr:            ":" + strconv.Itoa(portNumber),
		DatabaseURL:         databaseURL.String(),
		JWTSecret:           []byte(secret),
		AccessTokenLifetime: tokenLifetime,
		AllowedOrigins:      origins,
	}, nil
}

func envOr(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}

func splitOrigins(value string) []string {
	parts := strings.Split(value, ",")
	origins := make([]string, 0, len(parts))
	for _, part := range parts {
		if origin := strings.TrimSpace(part); origin != "" {
			origins = append(origins, origin)
		}
	}
	return origins
}
