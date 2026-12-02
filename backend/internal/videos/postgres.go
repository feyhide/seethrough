package videos

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Video is the public metadata returned for an uploaded source video.
type Video struct {
	ID              string    `json:"id"`
	Title           string    `json:"title"`
	Status          string    `json:"status"`
	OriginalSize    int64     `json:"original_size_bytes"`
	CreatedAt       time.Time `json:"created_at"`
}

// Repository persists a user's uploaded video metadata.
type Repository interface {
	CreateUpload(context.Context, string, string, int64) (Video, error)
	MarkProcessing(context.Context, string, string, string) error
	Delete(context.Context, string, string) error
	ListByOwner(context.Context, string) ([]Video, error)
}

// PostgresRepository stores videos in Postgres.
type PostgresRepository struct { pool *pgxpool.Pool }

// NewPostgresRepository creates a video repository backed by Postgres.
func NewPostgresRepository(pool *pgxpool.Pool) *PostgresRepository {
	return &PostgresRepository{pool: pool}
}

// CreateUpload reserves a video row before the object is written to storage.
func (r *PostgresRepository) CreateUpload(ctx context.Context, ownerID, title string, size int64) (Video, error) {
	const query = `
		INSERT INTO videos (owner_id, title, original_key, original_size_bytes)
		VALUES ($1, $2, 'pending', $3)
		RETURNING id::text, title, status, original_size_bytes, created_at
	`
	var video Video
	if err := r.pool.QueryRow(ctx, query, ownerID, title, size).Scan(
		&video.ID, &video.Title, &video.Status, &video.OriginalSize, &video.CreatedAt,
	); err != nil {
		return Video{}, fmt.Errorf("insert video: %w", err)
	}
	return video, nil
}

// MarkProcessing records the final object key after its upload succeeds.
func (r *PostgresRepository) MarkProcessing(ctx context.Context, ownerID, videoID, key string) error {
	const query = `
		UPDATE videos
		SET original_key = $3, status = 'processing'
		WHERE id = $1 AND owner_id = $2
	`
	result, err := r.pool.Exec(ctx, query, videoID, ownerID, key)
	if err != nil {
		return fmt.Errorf("mark video uploaded: %w", err)
	}
	if result.RowsAffected() != 1 {
		return fmt.Errorf("video row disappeared before upload completion")
	}
	return nil
}

// Delete removes an owner's video metadata row.
func (r *PostgresRepository) Delete(ctx context.Context, ownerID, videoID string) error {
	if _, err := r.pool.Exec(ctx, `DELETE FROM videos WHERE id = $1 AND owner_id = $2`, videoID, ownerID); err != nil {
		return fmt.Errorf("delete video row: %w", err)
	}
	return nil
}

// ListByOwner returns the user's newest uploads first.
func (r *PostgresRepository) ListByOwner(ctx context.Context, ownerID string) ([]Video, error) {
	const query = `
		SELECT id::text, title, status, original_size_bytes, created_at
		FROM videos
		WHERE owner_id = $1
		ORDER BY created_at DESC
	`
	rows, err := r.pool.Query(ctx, query, ownerID)
	if err != nil {
		return nil, fmt.Errorf("list videos: %w", err)
	}
	defer rows.Close()

	videos := make([]Video, 0)
	for rows.Next() {
		var video Video
		if err := rows.Scan(&video.ID, &video.Title, &video.Status, &video.OriginalSize, &video.CreatedAt); err != nil {
			return nil, fmt.Errorf("scan video: %w", err)
		}
		videos = append(videos, video)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate videos: %w", err)
	}
	return videos, nil
}
