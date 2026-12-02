package httpapi

import (
	"context"
	"errors"
	"fmt"
	"io"
	"mime"
	"net/http"
	"path"
	"strings"

	"seethrough/backend/internal/auth"
	"seethrough/backend/internal/storage"
	"seethrough/backend/internal/videos"
)

const maxVideoUploadBytes int64 = 2 << 30
const maxMultipartOverhead int64 = 1 << 20

type tokenParser interface {
	ParseToken(string) (*auth.Claims, error)
}

type videoRepository interface {
	CreateUpload(context.Context, string, string, int64) (videos.Video, error)
	MarkProcessing(context.Context, string, string, string) error
	Delete(context.Context, string, string) error
	ListByOwner(context.Context, string) ([]videos.Video, error)
}

// VideoHandler serves authenticated video upload and listing requests.
type VideoHandler struct {
	repository videoRepository
	storage    storage.Storage
	parser     tokenParser
}

// NewVideoHandler constructs a video handler backed by Postgres and S3 storage.
func NewVideoHandler(repository videoRepository, objectStorage storage.Storage, parser tokenParser) *VideoHandler {
	return &VideoHandler{repository: repository, storage: objectStorage, parser: parser}
}

type authenticatedUser struct {
	id   string
	role auth.Role
}

type userContextKey struct{}

func authenticatedUserFrom(ctx context.Context) authenticatedUser {
	user, _ := ctx.Value(userContextKey{}).(authenticatedUser)
	return user
}

func requireAuthentication(parser tokenParser) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			parts := strings.Fields(r.Header.Get("Authorization"))
			if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
				writeJSON(w, http.StatusUnauthorized, errorBody{Error: errorDetail{Code: "unauthorized", Message: "sign in to continue"}})
				return
			}
			claims, err := parser.ParseToken(parts[1])
			if err != nil {
				writeJSON(w, http.StatusUnauthorized, errorBody{Error: errorDetail{Code: "unauthorized", Message: "your session is invalid or expired; sign in again"}})
				return
			}
			user := authenticatedUser{id: claims.Subject, role: claims.Role}
			next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), userContextKey{}, user)))
		})
	}
}

func requireCreator(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if authenticatedUserFrom(r.Context()).role != auth.RoleCreator {
			writeJSON(w, http.StatusForbidden, errorBody{Error: errorDetail{Code: "creator_required", Message: "switch to a creator account to upload videos"}})
			return
		}
		next.ServeHTTP(w, r)
	})
}

// List returns the signed-in user's video library.
func (h *VideoHandler) List(w http.ResponseWriter, r *http.Request) {
	user := authenticatedUserFrom(r.Context())
	items, err := h.repository.ListByOwner(r.Context(), user.id)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errorBody{Error: errorDetail{Code: "internal_error", Message: "could not load your videos"}})
		return
	}
	writeData(w, http.StatusOK, items)
}

// Upload validates and stores one MP4 source, then records it as awaiting processing.
func (h *VideoHandler) Upload(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, maxVideoUploadBytes+maxMultipartOverhead)
	if err := r.ParseMultipartForm(32 << 20); err != nil {
		if r.MultipartForm != nil {
			_ = r.MultipartForm.RemoveAll()
		}
	var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			writeJSON(w, http.StatusRequestEntityTooLarge, errorBody{Error: errorDetail{Code: "upload_too_large", Message: "MP4 files must be 2 GB or smaller"}})
			return
		}
		writeJSON(w, http.StatusBadRequest, errorBody{Error: errorDetail{Code: "invalid_upload", Message: "choose an MP4 file smaller than 2 GB"}})
		return
	}
	if r.MultipartForm != nil {
		defer r.MultipartForm.RemoveAll()
	}
	files := r.MultipartForm.File["file"]
	if len(files) != 1 {
		writeJSON(w, http.StatusBadRequest, errorBody{Error: errorDetail{Code: "invalid_upload", Message: "select one MP4 file"}})
		return
	}
	fileHeader := files[0]
	if fileHeader.Size < 12 || fileHeader.Size > maxVideoUploadBytes {
		writeJSON(w, http.StatusBadRequest, errorBody{Error: errorDetail{Code: "invalid_upload", Message: "the MP4 must be larger than zero bytes and no larger than 2 GB"}})
		return
	}
	filename := strings.ReplaceAll(fileHeader.Filename, "\\", "/")
	if !strings.EqualFold(path.Ext(filename), ".mp4") {
		writeJSON(w, http.StatusBadRequest, errorBody{Error: errorDetail{Code: "invalid_upload", Message: "only MP4 files are supported"}})
		return
	}
	contentType, _, err := mime.ParseMediaType(fileHeader.Header.Get("Content-Type"))
	if err != nil || (contentType != "video/mp4" && contentType != "application/octet-stream") {
		writeJSON(w, http.StatusBadRequest, errorBody{Error: errorDetail{Code: "invalid_upload", Message: "the selected file must be an MP4"}})
		return
	}
	titleValues := r.MultipartForm.Value["title"]
	title := ""
	if len(titleValues) > 0 {
		title = strings.TrimSpace(titleValues[0])
	}
	if title == "" {
		title = strings.TrimSuffix(path.Base(filename), path.Ext(filename))
	}
	if len(title) > 160 {
		writeJSON(w, http.StatusBadRequest, errorBody{Error: errorDetail{Code: "invalid_upload", Message: "video titles must be 160 characters or fewer"}})
		return
	}

	file, err := fileHeader.Open()
	if err != nil {
		writeJSON(w, http.StatusBadRequest, errorBody{Error: errorDetail{Code: "invalid_upload", Message: "could not read the selected file"}})
		return
	}
	defer file.Close()
	var fileSignature [12]byte
	if _, err := io.ReadFull(file, fileSignature[:]); err != nil || string(fileSignature[4:8]) != "ftyp" {
		writeJSON(w, http.StatusBadRequest, errorBody{Error: errorDetail{Code: "invalid_upload", Message: "the selected file does not contain an MP4 header"}})
		return
	}
	if _, err := file.Seek(0, io.SeekStart); err != nil {
		writeJSON(w, http.StatusBadRequest, errorBody{Error: errorDetail{Code: "invalid_upload", Message: "could not read the selected file"}})
		return
	}

	user := authenticatedUserFrom(r.Context())
	video, err := h.repository.CreateUpload(r.Context(), user.id, title, fileHeader.Size)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errorBody{Error: errorDetail{Code: "internal_error", Message: "could not create the video record"}})
		return
	}
	key := fmt.Sprintf("videos/%s/source.mp4", video.ID)
	if err := h.storage.Put(r.Context(), key, file, fileHeader.Size, "video/mp4"); err != nil {
		_ = h.repository.Delete(r.Context(), user.id, video.ID)
		writeJSON(w, http.StatusBadGateway, errorBody{Error: errorDetail{Code: "storage_error", Message: "the file could not be stored; please try again"}})
		return
	}
	if err := h.repository.MarkProcessing(r.Context(), user.id, video.ID, key); err != nil {
		_ = h.storage.Delete(context.Background(), key)
		_ = h.repository.Delete(context.Background(), user.id, video.ID)
		writeJSON(w, http.StatusInternalServerError, errorBody{Error: errorDetail{Code: "internal_error", Message: "the file was stored but its record could not be completed"}})
		return
	}
	video.Status = "processing"
	writeData(w, http.StatusCreated, video)
}
