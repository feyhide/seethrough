package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"seethrough/backend/internal/auth"
	"seethrough/backend/internal/config"
	"seethrough/backend/internal/db"
	"seethrough/backend/internal/httpapi"
	"seethrough/backend/internal/social"
	"seethrough/backend/internal/storage"
	"seethrough/backend/internal/videos"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	cfg, err := config.Load()
	if err != nil {
		logger.Error("load config", "error", err)
		os.Exit(1)
	}

	startupCtx, cancelStartup := context.WithTimeout(context.Background(), 10*time.Second)
	pool, err := db.Open(startupCtx, cfg.DatabaseURL)
	cancelStartup()
	if err != nil {
		logger.Error("connect to Postgres", "error", err)
		os.Exit(1)
	}
	defer pool.Close()

	authRepository := auth.NewPostgresRepository(pool)
	authService := auth.NewService(authRepository, cfg.JWTSecret, cfg.AccessTokenLifetime)
	objectStorage, err := storage.NewS3(context.Background(), cfg.S3)
	if err != nil {
		logger.Error("configure object storage", "error", err)
		os.Exit(1)
	}
	videoRepository := videos.NewPostgresRepository(pool)
	videoHandler := httpapi.NewVideoHandler(videoRepository, objectStorage, authService)

	likesRepo := social.NewPostgresRepository(pool)
	subscriptionsRepo := social.NewPostgresSubscriptionRepository(pool)
	historyRepo := social.NewPostgresHistoryRepository(pool)
	socialHandler := httpapi.NewSocialHandler(likesRepo, subscriptionsRepo, historyRepo, logger)

	server := &http.Server{
		Addr:              cfg.HTTPAddr,
		Handler:           httpapi.NewRouter(authService, cfg.AllowedOrigins, videoHandler, socialHandler),
		ReadHeaderTimeout: 5 * time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	go func() {
		<-ctx.Done()
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		if err := server.Shutdown(shutdownCtx); err != nil {
			logger.Error("shut down API", "error", err)
		}
	}()

	logger.Info("API listening", "addr", server.Addr)
	if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		logger.Error("serve API", "error", err)
		os.Exit(1)
	}
}
