package auth

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"

	"golang.org/x/crypto/bcrypt"
)

type memoryRepository struct {
	users map[string]User
	hashes map[string]string
}

func newMemoryRepository() *memoryRepository {
	return &memoryRepository{users: make(map[string]User), hashes: make(map[string]string)}
}

func (r *memoryRepository) Create(_ context.Context, email, passwordHash, displayName string, role Role) (User, error) {
	if _, exists := r.users[email]; exists {
		return User{}, ErrEmailTaken
	}
	user := User{ID: "user-1", Email: email, DisplayName: displayName, Role: role}
	r.users[email] = user
	r.hashes[email] = passwordHash
	return user, nil
}

func (r *memoryRepository) GetByEmail(_ context.Context, email string) (User, string, error) {
	user, exists := r.users[email]
	if !exists {
		return User{}, "", ErrInvalidCredentials
	}
	return user, r.hashes[email], nil
}

func TestRegisterAndLogin(t *testing.T) {
	repository := newMemoryRepository()
	service := NewService(repository, []byte(strings.Repeat("s", 32)), time.Minute)
	ctx := context.Background()

	registered, err := service.Register(ctx, "  Creator@Example.com ", "correct-horse", "Creator", RoleCreator)
	if err != nil {
		t.Fatalf("Register() error = %v", err)
	}
	if registered.User.Email != "creator@example.com" || registered.User.Role != RoleCreator {
		t.Fatalf("unexpected public user: %+v", registered.User)
	}
	userJSON, err := json.Marshal(registered.User)
	if err != nil {
		t.Fatalf("marshal public user: %v", err)
	}
	if strings.Contains(string(userJSON), "password_hash") {
		t.Fatal("public user unexpectedly exposes a password hash")
	}
	if cost, err := bcrypt.Cost([]byte(repository.hashes[registered.User.Email])); err != nil || cost < passwordCost {
		t.Fatalf("password hash cost = %d, error = %v; want at least %d", cost, err, passwordCost)
	}
	claims, err := service.ParseToken(registered.Token)
	if err != nil {
		t.Fatalf("ParseToken() error = %v", err)
	}
	if claims.Subject != registered.User.ID || claims.Role != RoleCreator {
		t.Fatalf("unexpected token claims: %+v", claims)
	}

	loggedIn, err := service.Login(ctx, "CREATOR@example.com", "correct-horse")
	if err != nil || loggedIn.User.ID != registered.User.ID {
		t.Fatalf("Login() = (%+v, %v), want same account", loggedIn, err)
	}
	if _, err := service.Login(ctx, "creator@example.com", "wrong-password"); !errors.Is(err, ErrInvalidCredentials) {
		t.Fatalf("wrong password error = %v, want ErrInvalidCredentials", err)
	}
}

func TestRegisterRejectsInvalidRoleAndDuplicateEmail(t *testing.T) {
	repository := newMemoryRepository()
	service := NewService(repository, []byte(strings.Repeat("s", 32)), time.Minute)
	ctx := context.Background()
	if _, err := service.Register(ctx, "viewer@example.com", "correct-horse", "Viewer", "admin"); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("invalid role error = %v, want ErrInvalidInput", err)
	}
	if _, err := service.Register(ctx, "viewer@example.com", "correct-horse", "Viewer", RoleViewer); err != nil {
		t.Fatalf("Register() error = %v", err)
	}
	if _, err := service.Register(ctx, "VIEWER@example.com", "correct-horse", "Viewer", RoleViewer); !errors.Is(err, ErrEmailTaken) {
		t.Fatalf("duplicate email error = %v, want ErrEmailTaken", err)
	}
}

func TestParseTokenRejectsTamperedSignature(t *testing.T) {
	service := NewService(newMemoryRepository(), []byte(strings.Repeat("s", 32)), time.Minute)
	result, err := service.Register(context.Background(), "viewer@example.com", "correct-horse", "Viewer", RoleViewer)
	if err != nil {
		t.Fatalf("Register() error = %v", err)
	}
	separator := strings.LastIndex(result.Token, ".")
	tampered := result.Token[:separator+1] + strings.Repeat("A", 43)
	if _, err := service.ParseToken(tampered); !errors.Is(err, ErrInvalidCredentials) {
		t.Fatalf("tampered token error = %v, want ErrInvalidCredentials", err)
	}
}
