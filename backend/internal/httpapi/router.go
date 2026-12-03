package httpapi

import (
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
)

// NewRouter creates the HTTP router for health, authentication, and optional video routes.
func NewRouter(authService authOperations, allowedOrigins []string, videoHandlers ...*VideoHandler, socialHandlers ...*SocialHandler) http.Handler {
	router := chi.NewRouter()
	router.Use(cors(allowedOrigins))
	router.Use(middleware.RequestID)
	router.Use(middleware.RealIP)
	router.Use(middleware.Logger)
	router.Use(middleware.Recoverer)

	authHandler := NewAuthHandler(authService)
	router.Get("/healthz", func(w http.ResponseWriter, _ *http.Request) {
		writeData(w, http.StatusOK, map[string]string{"status": "ok"})
	})
	router.NotFound(func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusNotFound, errorBody{Error: errorDetail{Code: "not_found", Message: "route not found"}})
	})
	router.MethodNotAllowed(func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusMethodNotAllowed, errorBody{Error: errorDetail{Code: "method_not_allowed", Message: "method not allowed"}})
	})
	router.Route("/api/auth", func(api chi.Router) {
		api.Post("/register", authHandler.Register)
		api.Post("/login", authHandler.Login)
	})
	if len(videoHandlers) > 0 && videoHandlers[0] != nil {
		videoHandler := videoHandlers[0]
		router.Get("/api/catalog/videos", videoHandler.Catalog)
		router.Get("/api/telemetry/sessions", videoHandler.PlaybackSummaries)
		router.Get("/api/playback/{videoID}", videoHandler.Playback)
		router.Get("/api/playback/{videoID}/thumbnail", videoHandler.PlaybackThumbnail)
		router.Get("/api/playback/{videoID}/assets/{asset}", videoHandler.PlaybackAsset)
		router.Post("/api/playback/{videoID}/sessions", videoHandler.StartPlaybackSession)
		router.Post("/api/playback/sessions/{sessionID}/events", videoHandler.RecordPlaybackEvents)
		router.Post("/api/playback/sessions/{sessionID}/end", videoHandler.EndPlaybackSession)
		router.Group(func(api chi.Router) {
			api.Use(requireAuthentication(videoHandler.parser))
			api.Get("/api/videos", videoHandler.List)
			api.With(requireCreator).Post("/api/videos", videoHandler.Upload)
			api.With(requireCreator).Post("/api/videos/{videoID}/retry", videoHandler.Retry)
		})
	}
	if len(socialHandlers) > 0 && socialHandlers[0] != nil {
		socialHandler := socialHandlers[0]
		// Public endpoint for like counts
		router.Get("/api/videos/{videoID}/likes", socialHandler.GetVideoLikes)
		router.Route("/api", func(api chi.Router) {
			api.Use(requireAuthentication(videoHandlers[0].parser))
			api.Post("/videos/{videoID}/like", socialHandler.ToggleLike)
			api.Get("/videos/{videoID}/like-status", socialHandler.GetLikeStatus)
			api.Post("/users/{userID}/subscribe", socialHandler.ToggleSubscription)
			api.Get("/users/{userID}/subscription-status", socialHandler.GetSubscriptionStatus)
			api.Get("/user/history", socialHandler.GetUserHistory)
		})
	}
	return router
}

func cors(allowedOrigins []string) func(http.Handler) http.Handler {
	allowed := make(map[string]struct{}, len(allowedOrigins))
	for _, origin := range allowedOrigins {
		allowed[origin] = struct{}{}
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			origin := r.Header.Get("Origin")
			_, isAllowed := allowed[origin]
			if origin != "" {
				w.Header().Add("Vary", "Origin")
			}
			if isAllowed {
				w.Header().Set("Access-Control-Allow-Origin", origin)
				w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
				w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
			}
			if r.Method == http.MethodOptions {
				if origin != "" && !isAllowed {
					w.WriteHeader(http.StatusForbidden)
					return
				}
				w.WriteHeader(http.StatusNoContent)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
