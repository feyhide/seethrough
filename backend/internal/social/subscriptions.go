package social

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Subscription represents a user's subscription to a creator.
type Subscription struct {
	ID           string
	SubscriberID string
	CreatorID    string
}

// SubscriptionRepository manages subscription data.
type SubscriptionRepository interface {
	ToggleSubscription(ctx context.Context, subscriberID, creatorID string) (bool, error)
	GetUserSubscriptions(ctx context.Context, userID string) ([]string, error)
	GetCreatorSubscribers(ctx context.Context, creatorID string) (int, error)
	IsSubscribed(ctx context.Context, subscriberID, creatorID string) (bool, error)
}

type PostgresSubscriptionRepository struct {
	pool *pgxpool.Pool
}

// NewPostgresSubscriptionRepository creates a subscription repository backed by Postgres.
func NewPostgresSubscriptionRepository(pool *pgxpool.Pool) *PostgresSubscriptionRepository {
	return &PostgresSubscriptionRepository{pool: pool}
}

// ToggleSubscription adds or removes a subscription. Returns true if subscribed, false if unsubscribed.
func (r *PostgresSubscriptionRepository) ToggleSubscription(ctx context.Context, subscriberID, creatorID string) (bool, error) {
	// Postgres has no ON CONFLICT DO DELETE. Delete existing row if present;
	// insert only when nothing was deleted (toggle).
	const query = `
		WITH deleted AS (
			DELETE FROM subscriptions
			WHERE subscriber_id = $1 AND creator_id = $2
			RETURNING 1
		), inserted AS (
			INSERT INTO subscriptions (subscriber_id, creator_id)
			SELECT $1, $2
			WHERE NOT EXISTS (SELECT 1 FROM deleted)
			RETURNING 1
		)
		SELECT EXISTS (SELECT 1 FROM inserted)
	`
	var inserted bool
	err := r.pool.QueryRow(ctx, query, subscriberID, creatorID).Scan(&inserted)
	if err != nil {
		return false, fmt.Errorf("toggle subscription: %w", err)
	}

	// Update subscriber count
	if inserted {
		_, err = r.pool.Exec(ctx, `UPDATE users SET subscriber_count = subscriber_count + 1 WHERE id = $1`, creatorID)
	} else {
		_, err = r.pool.Exec(ctx, `UPDATE users SET subscriber_count = subscriber_count - 1 WHERE id = $1`, creatorID)
	}
	if err != nil {
		return false, fmt.Errorf("update subscriber count: %w", err)
	}

	return inserted, nil
}

// GetUserSubscriptions returns creator IDs the user subscribes to.
func (r *PostgresSubscriptionRepository) GetUserSubscriptions(ctx context.Context, userID string) ([]string, error) {
	const query = `
		SELECT creator_id::text
		FROM subscriptions
		WHERE subscriber_id = $1
		ORDER BY created_at DESC
	`
	rows, err := r.pool.Query(ctx, query, userID)
	if err != nil {
		return nil, fmt.Errorf("get user subscriptions: %w", err)
	}
	defer rows.Close()

	var creatorIDs []string
	for rows.Next() {
		var creatorID string
		if err := rows.Scan(&creatorID); err != nil {
			return nil, fmt.Errorf("scan subscription: %w", err)
		}
		creatorIDs = append(creatorIDs, creatorID)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate subscriptions: %w", err)
	}
	return creatorIDs, nil
}

// GetCreatorSubscribers returns the count of subscribers for a creator.
func (r *PostgresSubscriptionRepository) GetCreatorSubscribers(ctx context.Context, creatorID string) (int, error) {
	const query = `SELECT COUNT(*) FROM subscriptions WHERE creator_id = $1`
	var count int
	err := r.pool.QueryRow(ctx, query, creatorID).Scan(&count)
	if err != nil {
		return 0, fmt.Errorf("get creator subscribers: %w", err)
	}
	return count, nil
}

// IsSubscribed checks if a user is subscribed to a creator.
func (r *PostgresSubscriptionRepository) IsSubscribed(ctx context.Context, subscriberID, creatorID string) (bool, error) {
	const query = `SELECT EXISTS(SELECT 1 FROM subscriptions WHERE subscriber_id = $1 AND creator_id = $2)`
	var exists bool
	err := r.pool.QueryRow(ctx, query, subscriberID, creatorID).Scan(&exists)
	if err != nil {
		return false, fmt.Errorf("check subscription: %w", err)
	}
	return exists, nil
}
