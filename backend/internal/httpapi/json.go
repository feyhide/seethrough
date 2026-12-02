package httpapi

import (
	"encoding/json"
	"errors"
	"net/http"

	"seethrough/backend/internal/auth"
)

type errorBody struct {
	Error errorDetail `json:"error"`
}

type errorDetail struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

func writeData(w http.ResponseWriter, status int, value any) {
	writeJSON(w, status, map[string]any{"data": value})
}

func writeError(w http.ResponseWriter, err error) {
	status := http.StatusInternalServerError
	detail := errorDetail{Code: "internal_error", Message: "an unexpected error occurred"}
	switch {
	case errors.Is(err, auth.ErrInvalidInput):
		status = http.StatusBadRequest
		detail = errorDetail{Code: "invalid_input", Message: "check the request fields and try again"}
	case errors.Is(err, auth.ErrEmailTaken):
		status = http.StatusConflict
		detail = errorDetail{Code: "email_taken", Message: "an account with this email already exists"}
	case errors.Is(err, auth.ErrInvalidCredentials):
		status = http.StatusUnauthorized
		detail = errorDetail{Code: "invalid_credentials", Message: "email or password is incorrect"}
	}
	writeJSON(w, status, errorBody{Error: detail})
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
