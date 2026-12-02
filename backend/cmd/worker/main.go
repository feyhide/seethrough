package main

import (
	"context"
	"log/slog"
	"os"
	"os/signal"
	"syscall"
	"time"

	"seethrough/backend/internal/config"
	"seethrough/backend/internal/db"
	"seethrough/backend/internal/processing"
	"seethrough/backend/internal/storage"
	"seethrough/backend/internal/videos"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	slog.SetDefault(logger)
	if err := run(); err != nil {
		logger.Error("video worker stopped with an error", "error", err)
		os.Exit(1)
	}
}

func run() error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	startupCtx, cancelStartup := context.WithTimeout(context.Background(), 10*time.Second)
	pool, err := db.Open(startupCtx, cfg.DatabaseURL)
	cancelStartup()
	if err != nil {
		return err
	}
	defer pool.Close()

	objectStorage, err := storage.NewS3(context.Background(), cfg.S3)
	if err != nil {
		return err
	}
	worker := processing.NewWorker(
		videos.NewPostgresRepository(pool),
		objectStorage,
		cfg.FFmpegPath,
		cfg.FFprobePath,
		cfg.TempDir,
	)
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	return worker.Run(ctx)
}
