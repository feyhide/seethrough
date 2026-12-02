package auth

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

// PostgresRepository stores accounts in Postgres.
type PostgresRepository struct {
	pool *pgxpool.Pool
}

// NewPostgresRepository constructs an account repository backed by Postgres.
func NewPostgresRepository(pool *pgxpool.Pool) *PostgresRepository {
	return &PostgresRepository{pool: pool}
}

// Create inserts an account and returns its public fields.
func (r *PostgresRepository) Create(ctx context.Context, email, passwordHash, displayName string, role Role) (User, error) {
	const query = `
		INSERT INTO users (email, password_hash, display_name, role)
		VALUES ($1, $2, $3, $4)
		RETURNING id::text, email, display_name, role
	`
	var user User
	err := r.pool.QueryRow(ctx, query, email, passwordHash, displayName, role).Scan(
		&user.ID, &user.Email, &user.DisplayName, &user.Role,
	)
	if err != nil {
		var postgresError *pgconn.PgError
		if errors.As(err, &postgresError) && postgresError.Code == "23505" {
			return User{}, ErrEmailTaken
		}
		return User{}, fmt.Errorf("insert user: %w", err)
	}
	return user, nil
}

// GetByEmail finds an account by its case-insensitive email address.
func (r *PostgresRepository) GetByEmail(ctx context.Context, email string) (User, string, error) {
	const query = `
		SELECT id::text, email, password_hash, display_name, role
		FROM users
		WHERE lower(email) = lower($1)
	`
	var user User
	var passwordHash string
	err := r.pool.QueryRow(ctx, query, email).Scan(
		&user.ID, &user.Email, &passwordHash, &user.DisplayName, &user.Role,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return User{}, "", ErrInvalidCredentials
	}
	if err != nil {
		return User{}, "", fmt.Errorf("select user by email: %w", err)
	}
	return user, passwordHash, nil
}
