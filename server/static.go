package main

// The static site, for running without nginx (STATIC_DIR=../v2/out): the
// same lookups as the nginx config in deploy/, and its 404 page.

import (
	"io"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"
)

func staticSite(dir string) http.Handler {
	open := func(name string) (*os.File, os.FileInfo) {
		f, err := os.Open(filepath.Join(dir, filepath.FromSlash(name)))
		if err != nil {
			return nil, nil
		}
		info, err := f.Stat()
		if err != nil || info.IsDir() {
			f.Close()
			return nil, nil
		}
		return f, info
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		p := path.Clean("/" + r.URL.Path)
		if p == "/world3" {
			http.Redirect(w, r, "/", http.StatusMovedPermanently)
			return
		}
		for _, name := range []string{p, p + ".html", path.Join(p, "index.html")} {
			if f, info := open(name); f != nil {
				defer f.Close()
				if strings.HasPrefix(p, "/_next/static/") {
					w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
				}
				http.ServeContent(w, r, info.Name(), info.ModTime(), f)
				return
			}
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.WriteHeader(http.StatusNotFound)
		if f, _ := open("/404.html"); f != nil {
			defer f.Close()
			_, _ = io.Copy(w, f)
		}
	})
}
