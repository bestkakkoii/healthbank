// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT

// Package webui serves the verified frontend embedded in the application executable.
package webui

import (
	"bytes"
	"crypto/sha256"
	"embed"
	"fmt"
	"io/fs"
	"mime"
	"net/http"
	"path"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

//go:embed all:dist
var files embed.FS

var hashed = regexp.MustCompile(`^assets/[^/]+-[A-Z0-9]{8}\.[^.]+$`)
var entry = regexp.MustCompile(`/assets/main-[A-Z0-9]{8}\.(js|css)"`)

type asset struct {
	data []byte
	etag string
}

var embedded = sync.OnceValue(newHandler)

// Handler shares immutable representations and validators across server instances.
func Handler() http.Handler { return embedded() }

func newHandler() http.Handler {
	assets := make(map[string]asset)
	err := fs.WalkDir(files, "dist", func(name string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return err
		}
		data, err := files.ReadFile(name)
		if err != nil {
			return err
		}
		assets[strings.TrimPrefix(name, "dist/")] = asset{data, fmt.Sprintf(`"%x"`, sha256.Sum256(data))}
		return nil
	})
	if err != nil {
		panic(err)
	}
	var links []string
	for _, match := range entry.FindAllSubmatch(assets["index.html"].data, -1) {
		url := strings.TrimSuffix(string(match[0]), `"`)
		if string(match[1]) == "js" {
			links = append(links, "<"+url+">; rel=modulepreload")
		} else {
			links = append(links, "<"+url+">; rel=preload; as=style")
		}
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "GET" && r.Method != "HEAD" {
			w.WriteHeader(http.StatusMethodNotAllowed)
			return
		}
		name := strings.TrimPrefix(r.URL.Path, "/")
		if name == "frontend-build.json" || strings.HasSuffix(name, ".br") || strings.HasSuffix(name, ".gz") {
			http.NotFound(w, r)
			return
		}
		a, ok := assets[name]
		if !ok {
			if strings.Contains(name, ".") {
				http.NotFound(w, r)
				return
			}
			name = "index.html"
			a = assets[name]
		}
		h := w.Header()
		h.Set("Cache-Control", "no-cache")
		if hashed.MatchString(name) {
			h.Set("Cache-Control", "public, max-age=31536000, immutable")
		}
		if name == "index.html" {
			for _, link := range links {
				h.Add("Link", link)
			}
		}
		if name == "sw.js" {
			h.Set("Service-Worker-Allowed", "/")
		}
		typ := mime.TypeByExtension(path.Ext(name))
		switch path.Ext(name) {
		case ".webmanifest":
			typ = "application/manifest+json"
		case ".js":
			typ = "text/javascript; charset=utf-8"
		case ".css":
			typ = "text/css; charset=utf-8"
		case ".html":
			typ = "text/html; charset=utf-8"
		}
		if typ == "" {
			typ = http.DetectContentType(a.data)
		}
		h.Set("Content-Type", typ)
		if _, compressed := assets[name+".br"]; compressed {
			h.Add("Vary", "Accept-Encoding")
			switch encoding(strings.Join(r.Header.Values("Accept-Encoding"), ",")) {
			case "br":
				a = assets[name+".br"]
				h.Set("Content-Encoding", "br")
			case "gzip":
				a = assets[name+".gz"]
				h.Set("Content-Encoding", "gzip")
			case "none":
				w.WriteHeader(http.StatusNotAcceptable)
				return
			}
		}
		h.Set("ETag", a.etag)
		h.Set("Content-Length", strconv.Itoa(len(a.data)))
		http.ServeContent(w, r, name, time.Time{}, bytes.NewReader(a.data))
	})
}

func encoding(header string) string {
	weights := map[string]float64{}
	for part := range strings.SplitSeq(strings.ToLower(header), ",") {
		token, param, has := strings.Cut(part, ";")
		q := 1.0
		if has {
			value, err := strconv.ParseFloat(strings.TrimPrefix(strings.TrimSpace(param), "q="), 64)
			if err != nil || value < 0 || value > 1 {
				value = 0
			}
			q = value
		}
		weights[strings.TrimSpace(token)] = q
	}
	best := "none"
	maxQ := 0.0
	for _, name := range []string{"br", "gzip", "identity"} {
		q, ok := weights[name]
		if !ok {
			q, ok = weights["*"]
			if name == "identity" && (!ok || q > 0) {
				if best == "none" {
					return "identity"
				}
				continue
			}
		}
		if q > maxQ {
			best, maxQ = name, q
		}
	}
	return best
}
