// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

package server

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestLocalAddress(t *testing.T) {
	for _, value := range []string{"127.0.0.1:8787", "[::1]:8787"} {
		if err := ValidateLocalAddress(value); err != nil {
			t.Fatalf("local address rejected: %v", err)
		}
	}
	for _, value := range []string{"0.0.0.0:8787", "[::]:8787", ":8787", "localhost:8787", "192.0.2.1:8787", "127.0.0.1:0", "127.0.0.1:bad", "[::1%lo]:8787"} {
		if ValidateLocalAddress(value) == nil {
			t.Fatalf("unsafe local listener accepted: %q", value)
		}
	}
}

func TestLocalOnly(t *testing.T) {
	for _, tc := range []struct {
		name, remote, host string
		headers            http.Header
		allowed            bool
	}{
		{"direct", "127.0.0.1:32100", "127.0.0.1:8787", nil, true},
		{"localhost", "127.0.0.1:32100", "localhost:8787", http.Header{"Origin": {"http://localhost:8787"}}, true},
		{"ipv6", "[::1]:32100", "[::1]:8787", nil, true},
		{"remote", "192.0.2.1:32100", "localhost:8787", nil, false},
		{"malformed peer", "unknown", "localhost:8787", nil, false},
		{"public host", "127.0.0.1:32100", "example.invalid:8787", nil, false},
		{"rebinding host", "127.0.0.1:32100", "localhost.example.invalid:8787", nil, false},
		{"foreign origin", "127.0.0.1:32100", "localhost:8787", http.Header{"Origin": {"https://example.invalid"}}, false},
		{"other local port", "127.0.0.1:32100", "localhost:8787", http.Header{"Origin": {"http://localhost:9999"}}, false},
		{"opaque origin", "127.0.0.1:32100", "localhost:8787", http.Header{"Origin": {"null"}}, false},
		{"duplicate origin", "127.0.0.1:32100", "localhost:8787", http.Header{"Origin": {"http://localhost:8787", "http://localhost:8787"}}, false},
		{"cross site", "127.0.0.1:32100", "localhost:8787", http.Header{"Sec-Fetch-Site": {"cross-site"}}, false},
		{"proxy", "127.0.0.1:32100", "localhost:8787", http.Header{"Forwarded": {"for=127.0.0.1"}}, false},
		{"proxy empty header", "127.0.0.1:32100", "localhost:8787", http.Header{"X-Forwarded-Host": {""}}, false},
		{"real ip", "127.0.0.1:32100", "localhost:8787", http.Header{"X-Real-Ip": {"127.0.0.1"}}, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			calls := 0
			handler := LocalOnly(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { calls++; w.WriteHeader(http.StatusNoContent) }))
			r := httptest.NewRequest(http.MethodGet, "http://localhost:8787/api/health", nil)
			r.RemoteAddr, r.Host = tc.remote, tc.host
			if tc.headers != nil {
				r.Header = tc.headers
			}
			w := httptest.NewRecorder()
			handler.ServeHTTP(w, r)
			if tc.allowed {
				if w.Code != http.StatusNoContent || calls != 1 {
					t.Fatalf("direct request rejected: %d", w.Code)
				}
			} else if w.Code != http.StatusForbidden || calls != 0 || w.Header().Get("Cache-Control") != "no-store" {
				t.Fatalf("rejected request reached app or was cacheable: %d, calls=%d", w.Code, calls)
			}
		})
	}
}
