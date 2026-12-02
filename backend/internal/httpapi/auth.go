package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"

	"seethrough/backend/internal/auth"
)

const maxAuthRequestBytes = 16 << 10

type authOperations interface {
	Register(ctx context.Context, email, password, displayName string, role auth.Role) (auth.Result, error)
	Login(ctx context.Context, email, password string) (auth.Result, error)
}

// AuthHandler serves registration and login endpoints.
type AuthHandler struct {
	service authOperations
}

type registerRequest struct {
	Email       string    `json:"email"`
	Password    string    `json:"password"`
	DisplayName string    `json:"display_name"`
	Role        auth.Role `json:"role"`
}

type loginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

// NewAuthHandler constructs an authentication HTTP handler.
func NewAuthHandler(service authOperations) *AuthHandler {
	return &AuthHandler{service: service}
}

// Register creates an account and returns a signed access token.
func (h *AuthHandler) Register(w http.ResponseWriter, r *http.Request) {
	var input registerRequest
	if err := decodeAuthRequest(w, r, &input); err != nil {
		writeError(w, auth.ErrInvalidInput)
		return
	}
	result, err := h.service.Register(r.Context(), input.Email, input.Password, input.DisplayName, input.Role)
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusCreated, result)
}

// Login verifies credentials and returns a signed access token.
func (h *AuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var input loginRequest
	if err := decodeAuthRequest(w, r, &input); err != nil {
		writeError(w, auth.ErrInvalidInput)
		return
	}
	result, err := h.service.Login(r.Context(), input.Email, input.Password)
	if err != nil {
		writeError(w, err)
		return
	}
	writeData(w, http.StatusOK, result)
}

func decodeAuthRequest(w http.ResponseWriter, r *http.Request, target any) error {
	r.Body = http.MaxBytesReader(w, r.Body, maxAuthRequestBytes)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		return err
	}
	var extra any
	if err := decoder.Decode(&extra); !errors.Is(err, io.EOF) {
		return errors.New("request must contain one JSON object")
	}
	return nil
}
