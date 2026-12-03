package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"mime"
	"net/http"
	"path"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"

	"seethrough/backend/internal/auth"
	"seethrough/backend/internal/storage"
	"seethrough/backend/internal/videos"
)

const (
	maxVideoUploadBytes int64 = 2 << 30
	maxMultipartOverhead int64 = 1 << 20
)

type tokenParser interface {
	ParseToken(string) (*auth.Claims, error)
}

type videoRepository interface {
	CreateUpload(context.Context, string, string, int64) (videos.Video, error)
	MarkProcessing(context.Context, string, string, string) error
	RetryFailed(context.Context, string, string) (bool, error)
	Delete(context.Context, string, string) error
	ListByOwner(context.Context, string) ([]videos.Video, error)
	GetPlayback(context.Context, string) (videos.PlaybackVideo, bool, error)
	ListCatalog(context.Context, int) ([]videos.CatalogVideo, error)
	CreatePlaybackSession(context.Context, string, string) (string, bool, error)
	AddPlaybackEvents(context.Context, string, []videos.PlaybackEvent) error
	EndPlaybackSession(context.Context, string) error
	ListPlaybackSummaries(context.Context, int) ([]videos.PlaybackSummary, error)
	IncrementViewCount(context.Context, string) error
}

// VideoHandler serves video upload, listing, and playback requests.
type VideoHandler struct {
	repository videoRepository
	storage    storage.Storage
	parser     tokenParser
}

type playbackResponse struct {
	ID              string `json:"id"`
	Title           string `json:"title"`
	CreatorName     string `json:"creator_name"`
	CreatorID       string `json:"creator_id"`
	DurationSeconds int    `json:"duration_seconds"`
	ManifestURL     string `json:"manifest_url"`
	ViewCount       int    `json:"view_count"`
}

type catalogResponse struct {
	ID              string    `json:"id"`
	Title           string    `json:"title"`
	CreatorName     string    `json:"creator_name"`
	Category        string    `json:"category"`
	DurationSeconds int       `json:"duration_seconds"`
	CreatedAt       time.Time `json:"created_at"`
	ThumbnailURL    string    `json:"thumbnail_url"`
}

type playbackEventInput struct {
	TimeMS   int64    `json:"time_ms"`
	Kind     string   `json:"kind"`
	Quality  *int     `json:"quality_kbps"`
	Estimate *float64 `json:"estimated_bandwidth_kbps"`
	Buffer   *float64 `json:"buffer_seconds"`
}

type playbackEventsInput struct {
	Events []playbackEventInput `json:"events"`
}

type playbackEventResponse struct {
	SessionID       string    `json:"session_id"`
	VideoID         string    `json:"video_id"`
	Title           string    `json:"title"`
	NetworkProfile  string    `json:"network_profile"`
	StartedAt       time.Time `json:"started_at"`
	DurationSeconds int       `json:"duration_seconds"`
	AverageBitrate  int       `json:"average_bitrate_kbps"`
	Switches        int       `json:"switches"`
	Stalls          int       `json:"stalls"`
}

// Playback returns a ready video's public manifest URL and basic metadata.
func (h *VideoHandler) Playback(w http.ResponseWriter, r *http.Request) {
	videoID := chi.URLParam(r, "videoID")
	video, found, err := h.repository.GetPlayback(r.Context(), videoID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errorBody{Error: errorDetail{Code: "internal_error", Message: "could not load video playback"}})
		return
	}
	if !found {
		writeJSON(w, http.StatusNotFound, errorBody{Error: errorDetail{Code: "video_unavailable", Message: "this video is not ready to play"}})
		return
	}
	// Increment view count on each fetch
	_ = h.repository.IncrementViewCount(r.Context(), videoID)
	writeData(w, http.StatusOK, playbackResponse{
		ID: video.ID, Title: video.Title, CreatorName: video.CreatorName, CreatorID: video.CreatorID, DurationSeconds: video.DurationSeconds,
		ManifestURL: "/api/playback/" + video.ID + "/assets/manifest.mpd",
		ViewCount: video.ViewCount,
	})
}

// Catalog returns recent videos that are ready to play.
func (h *VideoHandler) Catalog(w http.ResponseWriter, r *http.Request) {
	items, err := h.repository.ListCatalog(r.Context(), 48)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errorBody{Error: errorDetail{Code: "internal_error", Message: "could not load the video catalog"}})
		return
	}
	response := make([]catalogResponse, 0, len(items))
	for _, item := range items {
		if item.ThumbnailKey != "videos/"+item.ID+"/thumbnail.jpg" {
			continue
		}
		response = append(response, catalogResponse{
			ID: item.ID, Title: item.Title, CreatorName: item.CreatorName, Category: item.Category,
			DurationSeconds: item.DurationSeconds, CreatedAt: item.CreatedAt,
			ThumbnailURL: "/api/playback/" + item.ID + "/thumbnail",
		})
	}
	writeData(w, http.StatusOK, response)
}

// PlaybackThumbnail streams the generated thumbnail for a ready video.
func (h *VideoHandler) PlaybackThumbnail(w http.ResponseWriter, r *http.Request) {
	videoID := chi.URLParam(r, "videoID")
	video, found, err := h.repository.GetPlayback(r.Context(), videoID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errorBody{Error: errorDetail{Code: "internal_error", Message: "could not load video thumbnail"}})
		return
	}
	if !found || video.ThumbnailKey != "videos/"+video.ID+"/thumbnail.jpg" {
		http.NotFound(w, r)
		return
	}
	object, err := h.storage.Get(r.Context(), video.ThumbnailKey)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer object.Body.Close()
	w.Header().Set("Content-Type", "image/jpeg")
	w.Header().Set("Content-Length", strconv.FormatInt(object.Size, 10))
	w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	_, _ = io.Copy(w, object.Body)
}

// StartPlaybackSession records an anonymous session for a ready video.
func (h *VideoHandler) StartPlaybackSession(w http.ResponseWriter, r *http.Request) {
	profile := "browser"
	if r.ContentLength != 0 {
		var input struct {
			NetworkProfile string `json:"network_profile"`
		}
		if err := decodeTelemetryJSON(w, r, &input, 1024); err != nil {
			writeJSON(w, http.StatusBadRequest, errorBody{Error: errorDetail{Code: "invalid_input", Message: "invalid playback session details"}})
			return
		}
		if input.NetworkProfile != "" {
			profile = input.NetworkProfile
		}
	}
	if len(profile) > 32 || !validNetworkProfile(profile) {
		writeJSON(w, http.StatusBadRequest, errorBody{Error: errorDetail{Code: "invalid_input", Message: "unsupported network profile"}})
		return
	}
	sessionID, found, err := h.repository.CreatePlaybackSession(r.Context(), chi.URLParam(r, "videoID"), profile)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errorBody{Error: errorDetail{Code: "internal_error", Message: "could not start playback session"}})
		return
	}
	if !found {
		writeJSON(w, http.StatusNotFound, errorBody{Error: errorDetail{Code: "video_unavailable", Message: "this video is not ready to play"}})
		return
	}
	writeData(w, http.StatusCreated, map[string]string{"session_id": sessionID})
}

// RecordPlaybackEvents stores a bounded batch of QoE observations.
func (h *VideoHandler) RecordPlaybackEvents(w http.ResponseWriter, r *http.Request) {
	var input playbackEventsInput
	if err := decodeTelemetryJSON(w, r, &input, 64<<10); err != nil || len(input.Events) == 0 || len(input.Events) > 100 {
		writeJSON(w, http.StatusBadRequest, errorBody{Error: errorDetail{Code: "invalid_input", Message: "send between 1 and 100 playback events"}})
		return
	}
	events := make([]videos.PlaybackEvent, 0, len(input.Events))
	for _, event := range input.Events {
		if event.TimeMS < 0 || event.TimeMS > 24*60*60*1000 ||
			(event.Kind != "quality_change" && event.Kind != "stall" && event.Kind != "resume" && event.Kind != "sample") ||
			(event.Quality != nil && (*event.Quality < 0 || *event.Quality > 100000)) ||
			(event.Estimate != nil && (math.IsNaN(*event.Estimate) || math.IsInf(*event.Estimate, 0) || *event.Estimate < 0 || *event.Estimate > 1000000)) ||
			(event.Buffer != nil && (math.IsNaN(*event.Buffer) || math.IsInf(*event.Buffer, 0) || *event.Buffer < 0 || *event.Buffer > 3600)) {
			writeJSON(w, http.StatusBadRequest, errorBody{Error: errorDetail{Code: "invalid_input", Message: "a playback event contains invalid measurements"}})
			return
		}
		events = append(events, videos.PlaybackEvent{
			TimeMS: event.TimeMS, Kind: event.Kind, Quality: event.Quality,
			Estimate: event.Estimate, Buffer: event.Buffer,
		})
	}
	if err := h.repository.AddPlaybackEvents(r.Context(), chi.URLParam(r, "sessionID"), events); err != nil {
		writeJSON(w, http.StatusInternalServerError, errorBody{Error: errorDetail{Code: "internal_error", Message: "could not record playback events"}})
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// EndPlaybackSession records the end of a playback session.
func (h *VideoHandler) EndPlaybackSession(w http.ResponseWriter, r *http.Request) {
	if err := h.repository.EndPlaybackSession(r.Context(), chi.URLParam(r, "sessionID")); err != nil {
		writeJSON(w, http.StatusInternalServerError, errorBody{Error: errorDetail{Code: "internal_error", Message: "could not end playback session"}})
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// PlaybackSummaries returns recent anonymous playback metrics for the Network Lab.
func (h *VideoHandler) PlaybackSummaries(w http.ResponseWriter, r *http.Request) {
	items, err := h.repository.ListPlaybackSummaries(r.Context(), 20)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errorBody{Error: errorDetail{Code: "internal_error", Message: "could not load playback sessions"}})
		return
	}
	response := make([]playbackEventResponse, 0, len(items))
	for _, item := range items {
		response = append(response, playbackEventResponse{
			SessionID: item.SessionID, VideoID: item.VideoID, Title: item.Title,
			NetworkProfile: item.NetworkProfile, StartedAt: item.StartedAt,
			DurationSeconds: item.DurationSeconds, AverageBitrate: item.AverageBitrate,
			Switches: item.Switches, Stalls: item.Stalls,
		})
	}
	writeData(w, http.StatusOK, response)
}

func decodeTelemetryJSON(w http.ResponseWriter, r *http.Request, target any, limit int64) error {
	r.Body = http.MaxBytesReader(w, r.Body, limit)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		return err
	}
	var extra any
	if err := decoder.Decode(&extra); err != io.EOF {
		return errors.New("request must contain one JSON object")
	}
	return nil
}

func validNetworkProfile(profile string) bool {
	switch profile {
	case "browser", "stable", "drop", "recovery", "lossy", "custom", "unknown":
		return true
	default:
		return false
	}
}

// PlaybackAsset streams a ready video's manifest or a sibling DASH asset.
func (h *VideoHandler) PlaybackAsset(w http.ResponseWriter, r *http.Request) {
	videoID := chi.URLParam(r, "videoID")
	asset := chi.URLParam(r, "asset")
	if asset == "" || asset == "." || path.Clean(asset) != asset || path.Base(asset) != asset {
		writeJSON(w, http.StatusBadRequest, errorBody{Error: errorDetail{Code: "invalid_asset", Message: "the requested playback asset is invalid"}})
		return
	}
	video, found, err := h.repository.GetPlayback(r.Context(), videoID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errorBody{Error: errorDetail{Code: "internal_error", Message: "could not load video playback"}})
		return
	}
	if !found {
		http.NotFound(w, r)
		return
	}
	if path.Base(video.ManifestKey) != "manifest.mpd" || path.Dir(video.ManifestKey) != "videos/"+video.ID+"/dash" {
		writeJSON(w, http.StatusInternalServerError, errorBody{Error: errorDetail{Code: "invalid_playback_record", Message: "video playback is unavailable"}})
		return
	}
	object, err := h.storage.Get(r.Context(), path.Join(path.Dir(video.ManifestKey), asset))
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer object.Body.Close()
	contentType := object.ContentType
	if contentType == "" {
		contentType = mime.TypeByExtension(path.Ext(asset))
	}
	if contentType == "" {
		contentType = "application/octet-stream"
	}
	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Content-Length", strconv.FormatInt(object.Size, 10))
	w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	if _, err := io.Copy(w, object.Body); err != nil {
		return
	}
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

// Retry requeues an owner's failed video for background processing.
func (h *VideoHandler) Retry(w http.ResponseWriter, r *http.Request) {
	user := authenticatedUserFrom(r.Context())
	retried, err := h.repository.RetryFailed(r.Context(), user.id, chi.URLParam(r, "videoID"))
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errorBody{Error: errorDetail{Code: "internal_error", Message: "could not retry video processing"}})
		return
	}
	if !retried {
		writeJSON(w, http.StatusNotFound, errorBody{Error: errorDetail{Code: "video_unavailable", Message: "this failed video cannot be retried"}})
		return
	}
	writeData(w, http.StatusAccepted, map[string]string{"status": "processing"})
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
		writeJSON(w, http.StatusBadRequest, errorBody{Error: errorDetail{Code: "invalid_upload", Message: "the MP4 must be at least 12 bytes and no larger than 2 GB"}})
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
