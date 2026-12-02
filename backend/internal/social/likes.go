package social

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Like represents a user's like on a video.
type Like struct {
	ID      string
	UserID  string
	VideoID string
}

// Repository manages like data.
type Repository interface {
	ToggleLike(ctx context.Context, userID, videoID string) (bool, error)
	GetUserLikes(ctx context.Context, userID string) ([]string, error)
	GetVideoLikes(ctx context.Context, videoID string) (int, error)
	IsLiked(ctx context.Context, userID, videoID string) (bool, error)
}

type PostgresRepository struct {
	pool *pgxpool.Pool
}

// NewPostgresRepository creates a like repository backed by Postgres.
func NewPostgresRepository(pool *pgxpool.Pool) *PostgresRepository {
	return &PostgresRepository{pool: pool}
}

// ToggleLike adds or removes a like. Returns true if liked, false if unliked.
func (r *PostgresRepository) ToggleLike(ctx context.Context, userID, videoID string) (bool, error) {
	const query = `
		INSERT INTO likes (user_id, video_id)
		VALUES ($1, $2)
		ON CONFLICT (user_id, video_id) DO DELETE
		RETURNING (xmax = 0) AS inserted
	`
	var inserted bool
	err := r.pool.QueryRow(ctx, query, userID, videoID).Scan(&inserted)
	if err != nil {
		return false, fmt.Errorf("toggle like: %w", err)
	}
	return inserted, nil
}

// GetUserLikes returns video IDs liked by the user.
func (r *PostgresRepository) GetUserLikes(ctx context.Context, userID string) ([]string, error) {
	const query = `
		SELECT video_id::text
		FROM likes
		WHERE user_id = $1
		ORDER BY created_at DESC
	`
	rows, err := r.pool.Query(ctx, query, userID)
	if err != nil {
		return nil, fmt.Errorf("get user likes: %w", err)
	}
	defer rows.Close()

	var videoIDs []string
	for rows.Next() {
		var videoID string
		if err := rows.Scan(&videoID); err != nil {
			return nil, fmt.Errorf("scan like: %w", err)
		}
		videoIDs = append(videoIDs, videoID)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate likes: %w", err)
	}
	return videoIDs, nil
}

// GetVideoLikes returns the count of likes for a video.
func (r *PostgresRepository) GetVideoLikes(ctx context.Context, videoID string) (int, error) {
	const query = `SELECT COUNT(*) FROM likes WHERE video_id = $1`
	var count int
	err := r.pool.QueryRow(ctx, query, videoID).Scan(&count)
	if err != nil {
		return 0, fmt.Errorf("get video likes: %w", err)
	}
	return count, nil
}

// IsLiked checks if a user has liked a video.
func (r *PostgresRepository) IsLiked(ctx context.Context, userID, videoID string) (bool, error) {
	const query = `SELECT EXISTS(SELECT 1 FROM likes WHERE user_id = $1 AND video_id = $2)`
	var exists bool
	err := r.pool.QueryRow(ctx, query, userID, videoID).Scan(&exists)
	if err != nil {
		return false, fmt.Errorf("check like: %w", err)
	}
	return exists, nil
}
