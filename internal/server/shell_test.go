// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
package server

import (
	"github.com/bestkakkoii/healthbank/internal/webui"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestShellPolicy(t *testing.T) {
	app := &App{mux: http.NewServeMux()}
	app.mux.Handle("/", webui.Handler())
	for _, url := range []string{"/", "/sw.js"} {
		w := httptest.NewRecorder()
		app.Handler().ServeHTTP(w, httptest.NewRequest("GET", url, nil))
		policy := w.Header().Get("Content-Security-Policy")
		for _, directive := range []string{"worker-src 'self';", "manifest-src 'self';", "script-src 'self';", "object-src 'none';"} {
			if !strings.Contains(policy, directive) {
				t.Error(url, directive)
			}
		}
	}
}
