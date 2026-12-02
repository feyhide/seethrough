package httpapi

import (
	"encoding/json"
	"net/http"

	"github.com/Course-Project-Video-Streaming-Platform/seethrough/backend/internal/social"
)

type SocialHandler struct {
	likesRepo         social.Repository
	subscriptionsRepo social.SubscriptionRepository
	historyRepo       social.HistoryRepository
}

func NewSocialHandler(
	likesRepo social.Repository,
	subscriptionsRepo social.SubscriptionRepository,
	historyRepo social.HistoryRepository,
) *SocialHandler {
	return &SocialHandler{
		likesRepo:         likesRepo,
		subscriptionsRepo: subscriptionsRepo,
		historyRepo:       historyRepo,
	}
}

// ToggleLike handles POST /api/videos/:videoId/like
func (h *SocialHandler) ToggleLike(w http.ResponseWriter, r *http.Request) {
	videoID := r.PathValue("videoId")
	user := authenticatedUserFrom(r.Context())

	liked, err := h.likesRepo.ToggleLike(r.Context(), user.id, videoID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errorBody{Error: errorDetail{Code: "internal_error", Message: "could not toggle like"}})
		return
	}

	writeData(w, http.StatusOK, map[string]any{"liked": liked})
}

// GetVideoLikes handles GET /api/videos/:videoId/likes
func (h *SocialHandler) GetVideoLikes(w http.ResponseWriter, r *http.Request) {
	videoID := r.PathValue("videoId")

	count, err := h.likesRepo.GetVideoLikes(r.Context(), videoID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errorBody{Error: errorDetail{Code: "internal_error", Message: "could not get likes"}})
		return
	}

	writeData(w, http.StatusOK, map[string]any{"count": count})
}

// ToggleSubscription handles POST /api/users/:userId/subscribe
func (h *SocialHandler) ToggleSubscription(w http.ResponseWriter, r *http.Request) {
	creatorID := r.PathValue("userId")
	user := authenticatedUserFrom(r.Context())

	subscribed, err := h.subscriptionsRepo.ToggleSubscription(r.Context(), user.id, creatorID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errorBody{Error: errorDetail{Code: "internal_error", Message: "could not toggle subscription"}})
		return
	}

	writeData(w, http.StatusOK, map[string]any{"subscribed": subscribed})
}

// GetUserHistory handles GET /api/user/history
func (h *SocialHandler) GetUserHistory(w http.ResponseWriter, r *http.Request) {
	user := authenticatedUserFrom(r.Context())

	history, err := h.historyRepo.GetUserHistory(r.Context(), user.id, 50)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errorBody{Error: errorDetail{Code: "internal_error", Message: "could not get history"}})
		return
	}

	writeData(w, http.StatusOK, history)
}

// GetLikeStatus handles GET /api/videos/:videoId/like-status
func (h *SocialHandler) GetLikeStatus(w http.ResponseWriter, r *http.Request) {
	videoID := r.PathValue("videoId")
	user := authenticatedUserFrom(r.Context())

	liked, err := h.likesRepo.IsLiked(r.Context(), user.id, videoID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errorBody{Error: errorDetail{Code: "internal_error", Message: "could not check like status"}})
		return
	}

	writeData(w, http.StatusOK, map[string]any{"liked": liked})
}

// GetSubscriptionStatus handles GET /api/users/:userId/subscription-status
func (h *SocialHandler) GetSubscriptionStatus(w http.ResponseWriter, r *http.Request) {
	creatorID := r.PathValue("userId")
	user := authenticatedUserFrom(r.Context())

	subscribed, err := h.subscriptionsRepo.IsSubscribed(r.Context(), user.id, creatorID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errorBody{Error: errorDetail{Code: "internal_error", Message: "could not check subscription status"}})
		return
	}

	writeData(w, http.StatusOK, map[string]any{"subscribed": subscribed})
}

type errorBody struct {
	Error errorDetail `json:"error"`
}

type errorDetail struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

func writeData(w http.ResponseWriter, status int, data any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(data)
}
