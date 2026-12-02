package auth

import (
	"context"
	"errors"
	"fmt"
	"net/mail"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
)

const passwordCost = 12
const tokenIssuer = "seethrough"

var (
	// ErrInvalidInput indicates account fields failed validation.
	ErrInvalidInput = errors.New("invalid input")
	// ErrEmailTaken indicates an account already uses the submitted email.
	ErrEmailTaken = errors.New("email already registered")
	// ErrInvalidCredentials represents an unrecognized email/password pair.
	ErrInvalidCredentials = errors.New("invalid email or password")
)

// Role identifies the authorization level assigned to an account.
type Role string

const (
	// RoleViewer permits ordinary playback access.
	RoleViewer Role = "viewer"
	// RoleCreator permits video publishing and management.
	RoleCreator Role = "creator"
)

// User is the public account shape returned by authentication operations.
type User struct {
	ID          string `json:"id"`
	Email       string `json:"email"`
	DisplayName string `json:"display_name"`
	Role        Role   `json:"role"`
}

// Repository persists and looks up account credentials.
type Repository interface {
	Create(context.Context, string, string, string, Role) (User, error)
	GetByEmail(context.Context, string) (User, string, error)
}

// Result contains a signed access token and its public account.
type Result struct {
	Token string `json:"token"`
	User  User   `json:"user"`
}

// Claims extends the registered JWT claims with the account role.
type Claims struct {
	Role Role `json:"role"`
	jwt.RegisteredClaims
}

// Service handles account registration, login, password hashing, and tokens.
type Service struct {
	repository Repository
	secret     []byte
	tokenTTL   time.Duration
	now        func() time.Time
}

// NewService constructs an authentication service.
func NewService(repository Repository, secret []byte, tokenTTL time.Duration) *Service {
	return &Service{repository: repository, secret: append([]byte(nil), secret...), tokenTTL: tokenTTL, now: time.Now}
}

// Register creates an account and returns a short-lived access token.
func (s *Service) Register(ctx context.Context, email, password, displayName string, role Role) (Result, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	displayName = strings.TrimSpace(displayName)
	parsedEmail, err := mail.ParseAddress(email)
	if err != nil || parsedEmail.Address != email || len(email) > 254 || displayName == "" || utf8.RuneCountInString(displayName) > 80 {
		return Result{}, ErrInvalidInput
	}
	if len(password) < 8 || len(password) > 72 {
		return Result{}, ErrInvalidInput
	}
	if role != RoleViewer && role != RoleCreator {
		return Result{}, ErrInvalidInput
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(password), passwordCost)
	if err != nil {
		return Result{}, fmt.Errorf("hash password: %w", err)
	}
	user, err := s.repository.Create(ctx, email, string(hash), displayName, role)
	if err != nil {
		return Result{}, fmt.Errorf("create account: %w", err)
	}
	return s.issue(user)
}

// Login verifies credentials and returns a short-lived access token.
func (s *Service) Login(ctx context.Context, email, password string) (Result, error) {
	email = strings.ToLower(strings.TrimSpace(email))
	parsedEmail, err := mail.ParseAddress(email)
	if err != nil || parsedEmail.Address != email || len(email) > 254 || password == "" || len(password) > 72 {
		return Result{}, ErrInvalidCredentials
	}
	user, passwordHash, err := s.repository.GetByEmail(ctx, email)
	if err != nil {
		if errors.Is(err, ErrInvalidCredentials) {
			return Result{}, ErrInvalidCredentials
		}
		return Result{}, fmt.Errorf("find account: %w", err)
	}
	if err := bcrypt.CompareHashAndPassword([]byte(passwordHash), []byte(password)); err != nil {
		return Result{}, ErrInvalidCredentials
	}
	return s.issue(user)
}

// ParseToken validates a signed token and returns its role-bearing claims.
func (s *Service) ParseToken(raw string) (*Claims, error) {
	claims := &Claims{}
	token, err := jwt.ParseWithClaims(raw, claims, func(token *jwt.Token) (any, error) {
		if token.Method.Alg() != jwt.SigningMethodHS256.Alg() {
			return nil, fmt.Errorf("unexpected signing algorithm %q", token.Method.Alg())
		}
		return s.secret, nil
	}, jwt.WithIssuer(tokenIssuer), jwt.WithExpirationRequired(), jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}))
	if err != nil || token == nil || !token.Valid || !validRole(claims.Role) || claims.Subject == "" {
		return nil, ErrInvalidCredentials
	}
	return claims, nil
}

func (s *Service) issue(user User) (Result, error) {
	now := s.now()
	claims := Claims{
		Role: user.Role,
		RegisteredClaims: jwt.RegisteredClaims{
			Issuer:    tokenIssuer,
			Subject:   user.ID,
			IssuedAt:  jwt.NewNumericDate(now),
			NotBefore: jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(s.tokenTTL)),
		},
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signed, err := token.SignedString(s.secret)
	if err != nil {
		return Result{}, fmt.Errorf("sign access token: %w", err)
	}
	return Result{Token: signed, User: user}, nil
}

func validRole(role Role) bool {
	return role == RoleViewer || role == RoleCreator
}
