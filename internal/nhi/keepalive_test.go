// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT

package nhi

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func TestKeepAliveRenewsOnlyAStaleTokenAndTimesARejectedRenewal(t *testing.T) {
	for _, tc := range []struct {
		name         string
		reject       func(http.ResponseWriter)
		status       int
		upstreamCode string
	}{
		{"http 401", func(w http.ResponseWriter) { w.WriteHeader(http.StatusUnauthorized) }, http.StatusUnauthorized, ""},
		{"official 9999", func(w http.ResponseWriter) {
			w.Header().Set("Content-Type", "application/json;charset=utf-8")
			_, _ = w.Write([]byte(`{"error_code":"9999"}`))
		}, 0, "9999"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var calls atomic.Int32
			var rejecting atomic.Bool
			s := providerFixture(t, func(w http.ResponseWriter, r *http.Request) {
				if r.URL.Path != refreshPath {
					t.Errorf("keepalive read %s", r.URL.Path)
					return
				}
				calls.Add(1)
				if rejecting.Load() {
					tc.reject(w)
					return
				}
				respondJSON(t, w, map[string]string{"error_code": "0000", "jwt_token": "synthetic.renewed.token"})
			})
			ctx := context.Background()
			if renewed, err := s.KeepAlive(ctx); err != nil || renewed || calls.Load() != 0 {
				t.Fatalf("a fresh token was renewed: %v", err)
			}
			s.tokenObtainedAt = time.Now().Add(-9 * time.Minute)
			if renewed, err := s.KeepAlive(ctx); err != nil || !renewed || calls.Load() != 1 || s.token != "synthetic.renewed.token" {
				t.Fatalf("a stale token was not renewed: %v", err)
			}
			rejecting.Store(true)
			s.tokenObtainedAt = time.Now().Add(-17 * time.Minute)
			_, err := s.KeepAlive(ctx)
			var upstream *Error
			if !errors.As(err, &upstream) || upstream.Code != "SESSION_EXPIRED" || upstream.HTTPStatus != tc.status || upstream.UpstreamCode != tc.upstreamCode || s.token != "" {
				t.Fatalf("a rejected renewal did not end the login: %v", err)
			}
			if upstream.TokenAge < 17*time.Minute || upstream.TokenAge > 18*time.Minute {
				t.Fatalf("token age at the rejection was not captured before the login was cleared: %v", upstream.TokenAge)
			}
			if encoded, _ := json.Marshal(upstream); strings.Contains(string(encoded), "TokenAge") || strings.Contains(string(encoded), "token_age") {
				t.Fatal("token age reached the API error wire format")
			}
			if _, err := s.KeepAlive(ctx); !errors.As(err, &upstream) || upstream.Code != "SESSION_EXPIRED" || calls.Load() != 2 {
				t.Fatal("keepalive contacted the official service for a cleared login")
			}
		})
	}
}

func TestOfficialRejectionOfAReadRecordsTheTokenAge(t *testing.T) {
	s := providerFixture(t, func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(http.StatusUnauthorized) })
	s.tokenObtainedAt = time.Now().Add(-5 * time.Minute)
	_, err := s.FetchProvider(context.Background(), "screen_oral", Query{})
	var upstream *Error
	if !errors.As(err, &upstream) || upstream.Code != "SESSION_EXPIRED" || s.token != "" {
		t.Fatalf("a rejected read did not end the login: %v", err)
	}
	if upstream.TokenAge < 5*time.Minute || upstream.TokenAge > 6*time.Minute {
		t.Fatalf("token age at the rejected read was not captured: %v", upstream.TokenAge)
	}
}
