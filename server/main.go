// The backend for hoangdesu.com: one chat room for everyone on the site, who
// is online right now, and the admin routes to look after both. In
// production nginx serves the static site (v2/out) and passes /api/ here.
package main

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"
)

type config struct {
	addr string
	db   string
	// origins besides the page's own, e.g. "https://hoangdesu.com"; localhost always works
	origins []string
	// the admin routes are off without it
	adminToken string
	// serve the static site too, for running without nginx
	static string
}

func configFromEnv() config {
	env := func(key, fallback string) string {
		if value := os.Getenv(key); value != "" {
			return value
		}
		return fallback
	}
	var origins []string
	for _, o := range strings.Split(os.Getenv("ALLOWED_ORIGINS"), ",") {
		if o = strings.TrimSpace(o); o != "" {
			origins = append(origins, o)
		}
	}
	return config{
		addr:       env("ADDR", "127.0.0.1:8787"),
		db:         env("DB_PATH", "chat.db"),
		origins:    origins,
		adminToken: os.Getenv("ADMIN_TOKEN"),
		static:     os.Getenv("STATIC_DIR"),
	}
}

func main() {
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, nil)))
	cfg := configFromEnv()

	store, err := openStore(cfg.db)
	if err != nil {
		slog.Error("cannot open the database", "path", cfg.db, "err", err)
		os.Exit(1)
	}
	defer store.Close()

	room := newRoom(store, cfg.origins)
	go prune(store)
	server := &http.Server{
		Addr:              cfg.addr,
		Handler:           routes(room, cfg),
		ReadHeaderTimeout: 10 * time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	stopped := make(chan struct{})
	go func() {
		defer close(stopped)
		<-ctx.Done()
		shutdown, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		// say goodbye to every socket, and wait for it to go out, so pages
		// reconnect to the next process instead of seeing the line drop
		room.close()
		room.wait(shutdown)
		_ = server.Shutdown(shutdown)
	}()

	slog.Info("listening", "addr", cfg.addr, "db", cfg.db, "static", cfg.static)
	if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		slog.Error("server stopped", "err", err)
		os.Exit(1)
	}
	<-stopped
	slog.Info("stopped")
}

func routes(room *Room, cfg config) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/ws", room.serveWS)
	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, map[string]any{"ok": true, "online": room.online()})
	})

	admin := func(handle func(w http.ResponseWriter, r *http.Request) (any, error)) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			if !isAdmin(r, cfg.adminToken) {
				http.Error(w, "unauthorized", http.StatusUnauthorized)
				return
			}
			body, err := handle(w, r)
			if err != nil {
				slog.Error("admin route failed", "path", r.URL.Path, "err", err)
				http.Error(w, "server error", http.StatusInternalServerError)
				return
			}
			writeJSON(w, body)
		}
	}
	mux.HandleFunc("GET /api/admin/stats", admin(func(http.ResponseWriter, *http.Request) (any, error) {
		return room.stats()
	}))
	mux.HandleFunc("GET /api/admin/messages", admin(func(http.ResponseWriter, *http.Request) (any, error) {
		return room.store.history(keepSize)
	}))
	mux.HandleFunc("GET /api/admin/visits", admin(func(w http.ResponseWriter, r *http.Request) (any, error) {
		limit, err := strconv.Atoi(r.URL.Query().Get("limit"))
		if err != nil || limit < 1 {
			limit = 100
		}
		return room.store.visits(min(limit, 1000))
	}))
	mux.HandleFunc("DELETE /api/admin/messages", admin(func(http.ResponseWriter, *http.Request) (any, error) {
		return map[string]bool{"cleared": true}, room.clear()
	}))
	mux.HandleFunc("DELETE /api/admin/messages/{id}", admin(func(w http.ResponseWriter, r *http.Request) (any, error) {
		id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
		if err != nil {
			return map[string]bool{"removed": false}, nil
		}
		removed, err := room.remove(id)
		return map[string]bool{"removed": removed}, err
	}))
	mux.HandleFunc("/api/", func(w http.ResponseWriter, r *http.Request) {
		http.Error(w, "not found", http.StatusNotFound)
	})

	if cfg.static != "" {
		mux.Handle("/", staticSite(cfg.static))
	}
	return mux
}

// visits are kept for a year, checked once a day
func prune(store *Store) {
	for {
		if n, err := store.pruneVisits(time.Now().AddDate(-1, 0, 0)); err != nil {
			slog.Error("cannot prune old visits", "err", err)
		} else if n > 0 {
			slog.Info("pruned old visits", "n", n)
		}
		time.Sleep(24 * time.Hour)
	}
}

func isAdmin(r *http.Request, token string) bool {
	if token == "" {
		return false
	}
	// compare digests so the check takes the same time whatever was sent
	given := sha256.Sum256([]byte(r.Header.Get("Authorization")))
	want := sha256.Sum256([]byte("Bearer " + token))
	return subtle.ConstantTimeCompare(given[:], want[:]) == 1
}

func writeJSON(w http.ResponseWriter, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	enc := json.NewEncoder(w)
	enc.SetIndent("", "  ")
	_ = enc.Encode(body)
}
