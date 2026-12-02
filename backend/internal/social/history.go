package social

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// WatchHistory represents a video a user has watched.
type WatchHistory struct {
	VideoID        string
	VideoTitle     string
	CreatorName    string
	ThumbnailKey   string
	DurationSec    int
	LastWatchedAt  time.Time
}

// HistoryRepository manages watch history data.
type HistoryRepository interface {
	GetUserHistory(ctx context.Context, userID string, limit int) ([]WatchHistory, error)
}

type PostgresHistoryRepository struct {
	pool *pgxpool.Pool
}

// NewPostgresHistoryRepository creates a history repository backed by Postgres.
func NewPostgresHistoryRepository(pool *pgxpool.Pool) *PostgresHistoryRepository {
	return &PostgresHistoryRepository{pool: pool}
}

// GetUserHistory returns the user's watch history.
func (r *PostgresHistoryRepository) GetUserHistory(ctx context.Context, userID string, limit int) ([]WatchHistory, error) {
	const query = `
		SELECT
			video.id::text,
			video.title,
			users.display_name,
			video.thumb_key,
			video.duration_s,
			MAX(session.started_at) as last_watched_at
		FROM playback_sessions AS session
		JOIN videos AS video ON video.id = session.video_id
		JOIN users ON users.id = video.owner_id
		WHERE session.user_id = $1
			AND video.status = 'ready'
			AND video.mpd_key IS NOT NULL
		GROUP BY video.id, video.title, users.display_name, video.thumb_key, video.duration_s
		ORDER BY last_watched_at DESC
		LIMIT $2
	`
	rows, err := r.pool.Query(ctx, query, userID, limit)
	if err != nil {
		return nil, fmt.Errorf("get user history: %w", err)
	}
	defer rows.Close()

	history := make([]WatchHistory, 0)
	for rows.Next() {
		var item WatchHistory
		if err := rows.Scan(
			&item.VideoID,
			&item.VideoTitle,
			&item.CreatorName,
			&item.ThumbnailKey,
			&item.DurationSec,
			&item.LastWatchedAt,
		); err != nil {
			return nil, fmt.Errorf("scan history: %w", err)
		}
		history = append(history, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate history: %w", err)
	}
	return history, nil
}
