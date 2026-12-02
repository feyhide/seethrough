package httpapi

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"seethrough/backend/internal/auth"
)

type stubAuthService struct {
	registerResult auth.Result
	registerError  error
	loginResult    auth.Result
	loginError     error
}

func (s stubAuthService) Register(context.Context, string, string, string, auth.Role) (auth.Result, error) {
	return s.registerResult, s.registerError
}

func (s stubAuthService) Login(context.Context, string, string) (auth.Result, error) {
	return s.loginResult, s.loginError
}

func TestRegisterReturnsDataEnvelopeAndCORS(t *testing.T) {
	service := stubAuthService{registerResult: auth.Result{
		Token: "signed-token",
		User:  auth.User{ID: "user-1", Email: "creator@example.com", DisplayName: "Creator", Role: auth.RoleCreator},
	}}
	handler := NewRouter(service, []string{"http://localhost:5173"})
	request := httptest.NewRequest(http.MethodPost, "/api/auth/register", strings.NewReader(
		`{"email":"creator@example.com","password":"correct-horse","display_name":"Creator","role":"creator"}`,
	))
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("Origin", "http://localhost:5173")
	response := httptest.NewRecorder()

	handler.ServeHTTP(response, request)

	if response.Code != http.StatusCreated {
		t.Fatalf("status = %d, want %d; body=%s", response.Code, http.StatusCreated, response.Body)
	}
	if !strings.Contains(response.Body.String(), `"data"`) || !strings.Contains(response.Body.String(), `"token":"signed-token"`) {
		t.Fatalf("response does not contain the expected data envelope: %s", response.Body)
	}
	if strings.Contains(response.Body.String(), "password_hash") {
		t.Fatalf("response leaked a password hash: %s", response.Body)
	}
	if got := response.Header().Get("Access-Control-Allow-Origin"); got != "http://localhost:5173" {
		t.Fatalf("CORS origin = %q, want frontend origin", got)
	}
}

func TestRegisterRejectsUnknownFields(t *testing.T) {
	handler := NewRouter(stubAuthService{}, nil)
	request := httptest.NewRequest(http.MethodPost, "/api/auth/register", strings.NewReader(
		`{"email":"creator@example.com","password":"correct-horse","display_name":"Creator","role":"creator","is_admin":true}`,
	))
	response := httptest.NewRecorder()

	handler.ServeHTTP(response, request)

	if response.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want %d", response.Code, http.StatusBadRequest)
	}
	if !strings.Contains(response.Body.String(), `"code":"invalid_input"`) {
		t.Fatalf("response has wrong error envelope: %s", response.Body)
	}
}

func TestLoginUsesGenericCredentialError(t *testing.T) {
	handler := NewRouter(stubAuthService{loginError: errors.Join(auth.ErrInvalidCredentials)}, nil)
	request := httptest.NewRequest(http.MethodPost, "/api/auth/login", strings.NewReader(
		`{"email":"creator@example.com","password":"wrong-password"}`,
	))
	response := httptest.NewRecorder()

	handler.ServeHTTP(response, request)

	if response.Code != http.StatusUnauthorized || !strings.Contains(response.Body.String(), "email or password is incorrect") {
		t.Fatalf("response = %d %s, want generic 401", response.Code, response.Body)
	}
}
