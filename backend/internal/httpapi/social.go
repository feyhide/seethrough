package httpapi

import (
	"log/slog"
	"net/http"

	"github.com/go-chi/chi/v5"
	"seethrough/backend/internal/social"
)

type SocialHandler struct {
	likesRepo         social.Repository
	subscriptionsRepo social.SubscriptionRepository
	historyRepo       social.HistoryRepository
	logger            *slog.Logger
}

func NewSocialHandler(
	likesRepo social.Repository,
	subscriptionsRepo social.SubscriptionRepository,
	historyRepo social.HistoryRepository,
	logger *slog.Logger,
) *SocialHandler {
	return &SocialHandler{
		likesRepo:         likesRepo,
		subscriptionsRepo: subscriptionsRepo,
		historyRepo:       historyRepo,
		logger:            logger,
	}
}

// ToggleLike handles POST /api/videos/:videoId/like
func (h *SocialHandler) ToggleLike(w http.ResponseWriter, r *http.Request) {
	videoID := chi.URLParam(r, "videoID")
	user := authenticatedUserFrom(r.Context())

	liked, err := h.likesRepo.ToggleLike(r.Context(), user.id, videoID)
	if err != nil {
		h.logger.Error("toggle like failed", "error", err, "user_id", user.id, "video_id", videoID)
		writeJSON(w, http.StatusInternalServerError, errorBody{Error: errorDetail{Code: "internal_error", Message: "could not toggle like"}})
		return
	}

	writeData(w, http.StatusOK, map[string]any{"liked": liked})
}

// GetVideoLikes handles GET /api/videos/:videoId/likes
func (h *SocialHandler) GetVideoLikes(w http.ResponseWriter, r *http.Request) {
	videoID := chi.URLParam(r, "videoID")

	count, err := h.likesRepo.GetVideoLikes(r.Context(), videoID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errorBody{Error: errorDetail{Code: "internal_error", Message: "could not get likes"}})
		return
	}

	writeData(w, http.StatusOK, map[string]any{"count": count})
}

// ToggleSubscription handles POST /api/users/:userId/subscribe
func (h *SocialHandler) ToggleSubscription(w http.ResponseWriter, r *http.Request) {
	creatorID := chi.URLParam(r, "userID")
	user := authenticatedUserFrom(r.Context())

	if user.id == creatorID {
		writeJSON(w, http.StatusBadRequest, errorBody{Error: errorDetail{Code: "invalid_input", Message: "you cannot subscribe to yourself"}})
		return
	}

	subscribed, err := h.subscriptionsRepo.ToggleSubscription(r.Context(), user.id, creatorID)
	if err != nil {
		h.logger.Error("toggle subscription failed", "error", err, "user_id", user.id, "creator_id", creatorID)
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
	videoID := chi.URLParam(r, "videoID")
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
	creatorID := chi.URLParam(r, "userID")
	user := authenticatedUserFrom(r.Context())

	subscribed, err := h.subscriptionsRepo.IsSubscribed(r.Context(), user.id, creatorID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errorBody{Error: errorDetail{Code: "internal_error", Message: "could not check subscription status"}})
		return
	}

	writeData(w, http.StatusOK, map[string]any{"subscribed": subscribed})
}
