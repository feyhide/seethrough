package videos

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Video is the public metadata returned for an uploaded source video.
type Video struct {
	ID              string    `json:"id"`
	Title           string    `json:"title"`
	Status          string    `json:"status"`
	OriginalSize    int64     `json:"original_size_bytes"`
	CreatedAt       time.Time `json:"created_at"`
	Error           string    `json:"error,omitempty"`
	MPDKey          string    `json:"mpd_key,omitempty"`
	ViewCount       int       `json:"view_count"`
}

// ProcessingJob contains the source information a worker needs to process a video.
type ProcessingJob struct {
	ID           string
	Title        string
	OriginalKey  string
	OriginalSize int64
}

// PlaybackVideo contains the public fields required to start a ready video.
type PlaybackVideo struct {
	ID              string
	Title           string
	CreatorName     string
	CreatorID       string
	DurationSeconds int
	ManifestKey     string
	ThumbnailKey    string
	ViewCount       int
}

// CatalogVideo contains public details for one completed upload.
type CatalogVideo struct {
	ID              string
	Title           string
	CreatorName     string
	Category        string
	DurationSeconds int
	CreatedAt       time.Time
	ThumbnailKey    string
}

// PlaybackEvent records a bounded QoE observation from the DASH player.
type PlaybackEvent struct {
	TimeMS     int64
	Kind       string
	Quality    *int
	Estimate   *float64
	Buffer     *float64
}

// PlaybackSummary contains aggregated metrics for a recent playback session.
type PlaybackSummary struct {
	SessionID       string
	VideoID         string
	Title           string
	NetworkProfile  string
	StartedAt       time.Time
	DurationSeconds int
	AverageBitrate  int
	Switches        int
	Stalls          int
}

// Rendition describes a generated video quality stored for playback.
type Rendition struct {
	Label       string
	BitrateKbps int
	Width       int
	Height      int
}

// ProcessingRepository supports claiming and completing queued video jobs.
type ProcessingRepository interface {
	ClaimNext(context.Context) (ProcessingJob, bool, error)
	MarkReady(context.Context, string, string, string, int, []Rendition) error
	MarkFailed(context.Context, string, string) error
	ReleaseClaim(context.Context, string) error
}

// Repository persists a user's uploaded video metadata.
type Repository interface {
	CreateUpload(context.Context, string, string, int64) (Video, error)
	MarkProcessing(context.Context, string, string, string) error
	RetryFailed(context.Context, string, string) (bool, error)
	Delete(context.Context, string, string) error
	ListByOwner(context.Context, string) ([]Video, error)
	GetPlayback(context.Context, string) (PlaybackVideo, bool, error)
	ListCatalog(context.Context, int) ([]CatalogVideo, error)
	CreatePlaybackSession(context.Context, string, string) (string, bool, error)
	AddPlaybackEvents(context.Context, string, []PlaybackEvent) error
	EndPlaybackSession(context.Context, string) error
	ListPlaybackSummaries(context.Context, int) ([]PlaybackSummary, error)
	IncrementViewCount(context.Context, string) error
}

// PostgresRepository stores videos in Postgres.
type PostgresRepository struct {
	pool *pgxpool.Pool
}

var _ ProcessingRepository = (*PostgresRepository)(nil)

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

// RetryFailed requeues an owner's failed video while preserving its original upload.
func (r *PostgresRepository) RetryFailed(ctx context.Context, ownerID, videoID string) (bool, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return false, fmt.Errorf("begin video retry: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	result, err := tx.Exec(ctx, `
		UPDATE videos
		SET status = 'processing', error = NULL, processing_started_at = NULL,
		    mpd_key = NULL, thumb_key = NULL, duration_s = NULL
		WHERE id = $1 AND owner_id = $2 AND status = 'failed' AND original_key <> 'pending'
	`, videoID, ownerID)
	if err != nil {
		return false, fmt.Errorf("requeue failed video: %w", err)
	}
	if result.RowsAffected() != 1 {
		return false, nil
	}
	if _, err := tx.Exec(ctx, `DELETE FROM renditions WHERE video_id = $1`, videoID); err != nil {
		return false, fmt.Errorf("clear old video renditions: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return false, fmt.Errorf("commit video retry: %w", err)
	}
	return true, nil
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
		SELECT id::text, title, status, original_size_bytes, created_at, COALESCE(error, ''), COALESCE(mpd_key, ''), view_count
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
		if err := rows.Scan(&video.ID, &video.Title, &video.Status, &video.OriginalSize, &video.CreatedAt, &video.Error, &video.MPDKey, &video.ViewCount); err != nil {
			return nil, fmt.Errorf("scan video: %w", err)
		}
		videos = append(videos, video)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate videos: %w", err)
	}
	return videos, nil
}

// GetPlayback returns a video's playback metadata only after processing completes.
func (r *PostgresRepository) GetPlayback(ctx context.Context, videoID string) (PlaybackVideo, bool, error) {
	const query = `
		SELECT video.id::text, video.title, users.display_name, video.owner_id::text, video.duration_s, video.mpd_key, video.thumb_key, video.view_count
		FROM videos AS video
		JOIN users ON users.id = video.owner_id
		WHERE video.id::text = $1 AND video.status = 'ready' AND video.mpd_key IS NOT NULL
	`
	var video PlaybackVideo
	err := r.pool.QueryRow(ctx, query, videoID).Scan(&video.ID, &video.Title, &video.CreatorName, &video.CreatorID, &video.DurationSeconds, &video.ManifestKey, &video.ThumbnailKey, &video.ViewCount)
	if errors.Is(err, pgx.ErrNoRows) {
		return PlaybackVideo{}, false, nil
	}
	if err != nil {
		return PlaybackVideo{}, false, fmt.Errorf("get playback video: %w", err)
	}
	return video, true, nil
}

// ListCatalog returns recent public uploads that have completed processing.
func (r *PostgresRepository) ListCatalog(ctx context.Context, limit int) ([]CatalogVideo, error) {
	const query = `
		SELECT video.id::text, video.title, users.display_name, video.category,
		       video.duration_s, video.created_at, video.thumb_key
		FROM videos AS video
		JOIN users ON users.id = video.owner_id
		WHERE video.status = 'ready' AND video.mpd_key IS NOT NULL AND video.thumb_key IS NOT NULL
		ORDER BY video.created_at DESC
		LIMIT $1
	`
	rows, err := r.pool.Query(ctx, query, limit)
	if err != nil {
		return nil, fmt.Errorf("list public video catalog: %w", err)
	}
	defer rows.Close()
	items := make([]CatalogVideo, 0)
	for rows.Next() {
		var item CatalogVideo
		if err := rows.Scan(&item.ID, &item.Title, &item.CreatorName, &item.Category, &item.DurationSeconds, &item.CreatedAt, &item.ThumbnailKey); err != nil {
			return nil, fmt.Errorf("scan public video catalog: %w", err)
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate public video catalog: %w", err)
	}
	return items, nil
}

// CreatePlaybackSession starts telemetry for a ready, public video.
func (r *PostgresRepository) CreatePlaybackSession(ctx context.Context, videoID, profile string) (string, bool, error) {
	const query = `
		INSERT INTO playback_sessions (video_id, network_profile)
		SELECT id, $2 FROM videos
		WHERE id::text = $1 AND status = 'ready' AND mpd_key IS NOT NULL
		RETURNING id::text
	`
	var sessionID string
	err := r.pool.QueryRow(ctx, query, videoID, profile).Scan(&sessionID)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", false, nil
	}
	if err != nil {
		return "", false, fmt.Errorf("create playback session: %w", err)
	}
	return sessionID, true, nil
}

// AddPlaybackEvents stores up to 100 validated observations as one transaction.
func (r *PostgresRepository) AddPlaybackEvents(ctx context.Context, sessionID string, events []PlaybackEvent) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin playback event batch: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	for _, event := range events {
		result, err := tx.Exec(ctx, `
			INSERT INTO playback_events (session_id, t_ms, kind, quality, est_bw_kbps, buffer_s)
			SELECT id, $2, $3, $4, $5, $6 FROM playback_sessions
			WHERE id::text = $1 AND ended_at IS NULL
		`, sessionID, event.TimeMS, event.Kind, event.Quality, event.Estimate, event.Buffer)
		if err != nil {
			return fmt.Errorf("insert playback event: %w", err)
		}
		if result.RowsAffected() != 1 {
			return errors.New("playback session does not exist or has ended")
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit playback event batch: %w", err)
	}
	return nil
}

// EndPlaybackSession marks a session ended without changing a prior end time.
func (r *PostgresRepository) EndPlaybackSession(ctx context.Context, sessionID string) error {
	_, err := r.pool.Exec(ctx, `
		UPDATE playback_sessions SET ended_at = COALESCE(ended_at, now())
		WHERE id::text = $1
	`, sessionID)
	if err != nil {
		return fmt.Errorf("end playback session: %w", err)
	}
	return nil
}

// ListPlaybackSummaries returns recent anonymous QoE summaries for the Network Lab.
func (r *PostgresRepository) ListPlaybackSummaries(ctx context.Context, limit int) ([]PlaybackSummary, error) {
	const query = `
		SELECT session.id::text, video.id::text, video.title, session.network_profile,
		       session.started_at,
		       GREATEST(0, EXTRACT(EPOCH FROM (COALESCE(session.ended_at, now()) - session.started_at)))::int,
		       COALESCE(AVG(event.quality) FILTER (WHERE event.kind = 'sample' AND event.quality IS NOT NULL), 0)::int,
		       COUNT(*) FILTER (WHERE event.kind = 'quality_change')::int,
		       COUNT(*) FILTER (WHERE event.kind = 'stall')::int
		FROM playback_sessions AS session
		JOIN videos AS video ON video.id = session.video_id
		LEFT JOIN playback_events AS event ON event.session_id = session.id
		GROUP BY session.id, video.id
		ORDER BY session.started_at DESC
		LIMIT $1
	`
	rows, err := r.pool.Query(ctx, query, limit)
	if err != nil {
		return nil, fmt.Errorf("list playback summaries: %w", err)
	}
	defer rows.Close()
	items := make([]PlaybackSummary, 0)
	for rows.Next() {
		var item PlaybackSummary
		if err := rows.Scan(&item.SessionID, &item.VideoID, &item.Title, &item.NetworkProfile,
			&item.StartedAt, &item.DurationSeconds, &item.AverageBitrate, &item.Switches, &item.Stalls); err != nil {
			return nil, fmt.Errorf("scan playback summary: %w", err)
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate playback summaries: %w", err)
	}
	return items, nil
}

// ClaimNext locks one queued job and gives the worker a time-limited lease.
func (r *PostgresRepository) ClaimNext(ctx context.Context) (ProcessingJob, bool, error) {
	const query = `
		WITH candidate AS (
			SELECT id
			FROM videos
			WHERE status = 'processing'
			  AND (processing_started_at IS NULL OR processing_started_at < now() - interval '3 hours')
			ORDER BY created_at ASC
			LIMIT 1
			FOR UPDATE SKIP LOCKED
		)
		UPDATE videos AS video
		SET processing_started_at = now()
		FROM candidate
		WHERE video.id = candidate.id
		RETURNING video.id::text, video.title, video.original_key, video.original_size_bytes
	`
	var job ProcessingJob
	err := r.pool.QueryRow(ctx, query).Scan(&job.ID, &job.Title, &job.OriginalKey, &job.OriginalSize)
	if errors.Is(err, pgx.ErrNoRows) {
		return ProcessingJob{}, false, nil
	}
	if err != nil {
		return ProcessingJob{}, false, fmt.Errorf("claim video processing job: %w", err)
	}
	return job, true, nil
}

// MarkReady persists the generated DASH outputs and rendition metadata atomically.
func (r *PostgresRepository) MarkReady(ctx context.Context, videoID, mpdKey, thumbKey string, durationSeconds int, renditions []Rendition) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin video completion: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	const update = `
		UPDATE videos
		SET status = 'ready', mpd_key = $2, thumb_key = $3, duration_s = $4,
		    error = NULL, processing_started_at = NULL
		WHERE id = $1 AND status = 'processing'
	`
	result, err := tx.Exec(ctx, update, videoID, mpdKey, thumbKey, durationSeconds)
	if err != nil {
		return fmt.Errorf("mark video ready: %w", err)
	}
	if result.RowsAffected() != 1 {
		return fmt.Errorf("video job is no longer processing")
	}
	for _, rendition := range renditions {
		_, err := tx.Exec(ctx, `
			INSERT INTO renditions (video_id, label, bitrate_kbps, width, height)
			VALUES ($1, $2, $3, $4, $5)
			ON CONFLICT (video_id, label) DO UPDATE
			SET bitrate_kbps = EXCLUDED.bitrate_kbps,
			    width = EXCLUDED.width,
			    height = EXCLUDED.height
		`, videoID, rendition.Label, rendition.BitrateKbps, rendition.Width, rendition.Height)
		if err != nil {
			return fmt.Errorf("save %s rendition: %w", rendition.Label, err)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit video completion: %w", err)
	}
	return nil
}

// MarkFailed records a failed processing attempt for display and troubleshooting.
func (r *PostgresRepository) MarkFailed(ctx context.Context, videoID, message string) error {
	const query = `
		UPDATE videos
		SET status = 'failed', error = $2, processing_started_at = NULL
		WHERE id = $1 AND status = 'processing'
	`
	if _, err := r.pool.Exec(ctx, query, videoID, message); err != nil {
		return fmt.Errorf("mark video failed: %w", err)
	}
	return nil
}

// ReleaseClaim makes an interrupted job available for another worker.
func (r *PostgresRepository) ReleaseClaim(ctx context.Context, videoID string) error {
	if _, err := r.pool.Exec(ctx, `UPDATE videos SET processing_started_at = NULL WHERE id = $1 AND status = 'processing'`, videoID); err != nil {
		return fmt.Errorf("release video job: %w", err)
	}
	return nil
}

// IncrementViewCount increments the view count for a video.
func (r *PostgresRepository) IncrementViewCount(ctx context.Context, videoID string) error {
	_, err := r.pool.Exec(ctx, `UPDATE videos SET view_count = view_count + 1 WHERE id = $1`, videoID)
	if err != nil {
		return fmt.Errorf("increment view count: %w", err)
	}
	return nil
}
