// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
package webui

import (
	"net/http/httptest"
	"strings"
	"testing"
)

func TestDelivery(t *testing.T) {
	handler := Handler()
	get := func(method, url, accept, tag string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(method, url, nil)
		r.Header.Set("Accept-Encoding", accept)
		if tag != "" {
			r.Header.Set("If-None-Match", tag)
		}
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		return w
	}
	index := get("GET", "/", "", "")
	if index.Code != 200 || len(index.Header().Values("Link")) < 2 || index.Header().Get("Cache-Control") != "no-cache" {
		t.Fatal(index.Header())
	}
	if get("GET", "/history/visit", "", "").Body.String() != index.Body.String() {
		t.Fatal("SPA fallback")
	}
	for _, url := range []string{"/unknown.js", "/sw.js.gz", "/frontend-build.json"} {
		if get("GET", url, "", "").Code != 404 {
			t.Error(url)
		}
	}
	for _, match := range entry.FindAllString(index.Body.String(), -1) {
		url := strings.TrimSuffix(match, `"`)
		if get("GET", url, "", "").Header().Get("Cache-Control") != "public, max-age=31536000, immutable" {
			t.Error(url)
		}
	}
	manifest := get("GET", "/manifest.webmanifest", "", "")
	if manifest.Code != 200 || manifest.Header().Get("Content-Type") != "application/manifest+json" || manifest.Header().Get("Cache-Control") != "no-cache" {
		t.Error("manifest", manifest.Code, manifest.Header())
	}
	tags := map[string]string{}
	for accept, want := range map[string]string{"": "", "gzip, br": "br", "br;q=0.2, gzip": "gzip", "gzip;q=0, br;q=0": "", "br;q=0, *": "gzip"} {
		w := get("GET", "/sw.js", accept, "")
		h := w.Header()
		if w.Code != 200 || h.Get("Content-Encoding") != want || h.Get("Service-Worker-Allowed") != "/" || h.Get("Cache-Control") != "no-cache" || h.Get("Vary") != "Accept-Encoding" || !strings.Contains(h.Get("Content-Type"), "javascript") {
			t.Error(accept, h)
		}
		tag := h.Get("ETag")
		if tag == "" || get("GET", "/sw.js", accept, tag).Code != 304 {
			t.Error("validator", accept)
		}
		tags[tag] = want
		head := get("HEAD", "/sw.js", accept, "")
		if head.Code != 200 || head.Body.Len() != 0 || head.Header().Get("Content-Length") != h.Get("Content-Length") {
			t.Error("HEAD", accept)
		}
	}
	if len(tags) != 3 || get("GET", "/sw.js", "*;q=0", "").Code != 406 {
		t.Error("negotiation")
	}
}
