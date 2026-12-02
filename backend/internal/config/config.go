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
	S3                  S3
	FFmpegPath          string
	FFprobePath         string
	TempDir             string
}

// S3 contains settings for an AWS S3 or S3-compatible object store.
type S3 struct {
	Endpoint        string
	Region          string
	Bucket          string
	AccessKeyID     string
	SecretAccessKey string
	UsePathStyle    bool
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

	tokenLifetime, err := time.ParseDuration(envOr("JWT_ACCESS_TTL", "168h"))
	if err != nil || tokenLifetime <= 0 || tokenLifetime > 720*time.Hour {
		return Config{}, fmt.Errorf("JWT_ACCESS_TTL must be a duration greater than zero and at most 720h (30 days)")
	}

	origins := splitOrigins(envOr("CORS_ALLOWED_ORIGINS", "http://127.0.0.1:5173,http://localhost:5173"))
	if len(origins) == 0 {
		return Config{}, fmt.Errorf("CORS_ALLOWED_ORIGINS must contain at least one origin")
	}

	s3Config, err := LoadS3()
	if err != nil {
		return Config{}, err
	}

	return Config{
		HTTPAddr:            ":" + strconv.Itoa(portNumber),
		DatabaseURL:         databaseURL.String(),
		JWTSecret:           []byte(secret),
		AccessTokenLifetime: tokenLifetime,
		AllowedOrigins:      origins,
		S3:                  s3Config,
		FFmpegPath:          envOr("FFMPEG_PATH", "ffmpeg"),
		FFprobePath:         envOr("FFPROBE_PATH", "ffprobe"),
		TempDir:             os.Getenv("TEMP_DIR"),
	}, nil
}

// LoadS3 reads and validates object store settings without requiring API or database settings.
func LoadS3() (S3, error) {
	cfg := S3{
		Endpoint:        os.Getenv("S3_ENDPOINT"),
		Region:          envOr("S3_REGION", "us-east-1"),
		Bucket:          os.Getenv("S3_BUCKET"),
		AccessKeyID:     os.Getenv("S3_ACCESS_KEY_ID"),
		SecretAccessKey: os.Getenv("S3_SECRET_ACCESS_KEY"),
		UsePathStyle:    os.Getenv("S3_ENDPOINT") != "",
	}
	if cfg.Bucket == "" {
		return S3{}, fmt.Errorf("S3_BUCKET must be set")
	}
	if (cfg.AccessKeyID == "") != (cfg.SecretAccessKey == "") {
		return S3{}, fmt.Errorf("S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY must either both be set or both be empty")
	}
	if raw := os.Getenv("S3_USE_PATH_STYLE"); raw != "" {
		usePathStyle, err := strconv.ParseBool(raw)
		if err != nil {
			return S3{}, fmt.Errorf("S3_USE_PATH_STYLE must be true or false")
		}
		cfg.UsePathStyle = usePathStyle
	}
	return cfg, nil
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
