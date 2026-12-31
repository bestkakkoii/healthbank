// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// Added to internal/server only by the synthetic connector test overlay.
package server

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/bestkakkoii/healthbank/internal/config"
	"github.com/bestkakkoii/healthbank/internal/nhi"
)

func TestSyntheticParallelClient(t *testing.T) {
	t.Chdir(t.TempDir())
	if err := os.MkdirAll(".tools/evidence/logs", 0700); err != nil {
		t.Fatal(err)
	}
	limits := config.DefaultResourceLimits()
	limits.SessionQueue = 2
	app, _ := resourceTestApp(t, limits)
	b := &browserFixture{app: app}
	b.refresh(t)
	connector, err := nhi.New()
	if err != nil {
		t.Fatal(err)
	}
	defer connector.Close()
	start := make(chan struct{})
	release := make(chan struct{})
	handler := app.withSession(func(w http.ResponseWriter, r *http.Request, _ *session) {
		<-release
		if _, err := connector.Challenge(r.Context()); err != nil {
			t.Error(err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	})
	const clients = 32
	results := make(chan *httptest.ResponseRecorder, clients)
	for range clients {
		go func() {
			w := httptest.NewRecorder()
			<-start
			handler(w, resourceRequest(b, "/api/test/challenge"))
			results <- w
		}()
	}
	close(start)
	for range clients - 3 {
		select {
		case w := <-results:
			var body struct {
				Error struct{ Code, Message string }
			}
			if w.Code != 429 || w.Header().Get("Retry-After") != "1" || json.Unmarshal(w.Body.Bytes(), &body) != nil || body.Error.Code != "session_busy" || body.Error.Message != "此連線正在處理其他工作，請稍後重試。" {
				t.Errorf("unexpected busy response %d", w.Code)
			}
		case <-time.After(2 * time.Second):
			close(release)
			t.Fatal("excess requests did not return promptly")
		}
	}
	close(release)
	for range 3 {
		if w := <-results; w.Code != 204 {
			t.Fatalf("admitted request status %d", w.Code)
		}
	}
	data, err := os.ReadFile(".tools/evidence/logs/a-upstream.txt")
	if err != nil {
		t.Fatal(err)
	}
	lines := strings.Split(strings.TrimSpace(string(data)), "\n")
	if len(lines) != 4 {
		t.Fatalf("got %d upstream calls", len(lines))
	}
	var last time.Time
	for _, line := range lines {
		fields := strings.Fields(line)
		now, err := time.Parse(time.RFC3339Nano, fields[0])
		if err != nil || fields[1] != "active=1" || now.Sub(last) < 300*time.Millisecond {
			t.Fatalf("pacing violation %s", line)
		}
		t.Log(line)
		last = now
	}
	t.Log("32 clients, 3 admitted, 29 HTTP 429 session_busy Retry-After=1, 4 upstream calls")
}
