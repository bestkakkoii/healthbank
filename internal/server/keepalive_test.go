// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT

package server

import (
	"bytes"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/bestkakkoii/healthbank/internal/nhi"
)

func TestKeepAliveRequiresAnOfficialLoginAndEndsAnExpiredOne(t *testing.T) {
	a, _, _ := testApp(t)
	b := &browserFixture{app: a}
	b.refresh(t)
	anonymous := decodeResponse[map[string]map[string]any](t, b.jsonRequest(t, http.MethodPost, "/api/session/keepalive", map[string]string{}), http.StatusUnauthorized)
	if anonymous["error"]["code"] != "login_required" {
		t.Fatal("an anonymous page was offered an official keepalive")
	}
	if missing := b.request(http.MethodPost, "/api/session/keepalive", strings.NewReader("{}"), "application/json", ""); missing.Code != http.StatusForbidden {
		t.Fatalf("keepalive accepted a request without the page token: %d", missing.Code)
	}
	// The synthetic connector holds no official token, like a login whose
	// renewal was already rejected: the session must end, not linger.
	s, _ := cacheVerifiedFixture(t, b, "SYNTHETIC_KEEPALIVE")
	before := b.cookie.Value
	expired := decodeResponse[map[string]map[string]any](t, b.jsonRequest(t, http.MethodPost, "/api/session/keepalive", map[string]string{}), http.StatusUnauthorized)
	if expired["error"]["code"] != "SESSION_EXPIRED" || b.cookie.Value == before {
		t.Fatal("an expired official login was not ended and rotated")
	}
	s.mu.Lock()
	official, mode := s.official, s.mode
	s.mu.Unlock()
	if official != nil || mode == "official" {
		t.Fatal("the retired session kept its official connector")
	}
}

func TestEndedOfficialLoginLogsOnlyTheTokenAge(t *testing.T) {
	for _, tc := range []struct {
		name   string
		age    time.Duration
		logged bool
	}{
		{"renewal rejected", 17*time.Minute + 3*time.Second, true},
		{"no token age (not an official rejection)", 0, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var logs bytes.Buffer
			previous := slog.Default()
			slog.SetDefault(slog.New(slog.NewJSONHandler(&logs, nil)))
			defer slog.SetDefault(previous)
			app := &App{mux: http.NewServeMux()}
			app.mux.HandleFunc("POST /api/session/keepalive", func(w http.ResponseWriter, r *http.Request) {
				app.upstreamError(w, r, &nhi.Error{Code: "SESSION_EXPIRED", Message: "健保署登入已逾時，請重新登入。", HTTPStatus: http.StatusUnauthorized, TokenAge: tc.age})
			})
			response := httptest.NewRecorder()
			app.Handler().ServeHTTP(response, httptest.NewRequest(http.MethodPost, "https://healthbank.test/api/session/keepalive", nil))
			if response.Code != http.StatusUnauthorized || strings.Contains(response.Body.String(), "token_age") {
				t.Fatal("token age reached the API response")
			}
			if !tc.logged {
				if logs.Len() != 0 {
					t.Fatalf("an ordinary authentication rejection was logged: %s", logs.String())
				}
				return
			}
			var entry struct {
				Message        string `json:"msg"`
				TokenAge       int    `json:"token_age_seconds"`
				UpstreamStatus int    `json:"upstream_status"`
			}
			if err := json.Unmarshal(logs.Bytes(), &entry); err != nil {
				t.Fatal(err)
			}
			if entry.Message != "official login ended" || entry.TokenAge != 1023 || entry.UpstreamStatus != http.StatusUnauthorized {
				t.Fatalf("the ended login was not logged with its token age: %s", logs.String())
			}
			for _, forbidden := range []string{"login_age", "renewals", "subject", "profile"} {
				if strings.Contains(logs.String(), forbidden) {
					t.Fatalf("the log carried more than the token age: %s", logs.String())
				}
			}
		})
	}
}
