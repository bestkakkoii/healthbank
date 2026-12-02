// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

package server

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/bestkakkoii/healthbank/internal/localai"
)

const syntheticResearchTask = "509af714-aea3-491c-ab65-dce178c53961"

type syntheticResearchService struct {
	mu      sync.Mutex
	wait    bool
	delay   time.Duration
	entered chan struct{}
	owner   string
	cancel  context.CancelFunc
	done    chan struct{}
	calls   int
	err     error
}

func (f *syntheticResearchService) Run(ctx context.Context, owner string, _ []byte) (*localai.InferenceResult, error) {
	f.mu.Lock()
	if f.cancel != nil {
		f.mu.Unlock()
		return nil, localai.ErrBusy
	}
	ctx, cancel := context.WithCancel(ctx)
	f.cancel, f.owner, f.done = cancel, owner, make(chan struct{})
	f.calls++
	if f.entered != nil {
		close(f.entered)
		f.entered = nil
	}
	f.mu.Unlock()
	defer func() { f.mu.Lock(); cancel(); f.cancel = nil; close(f.done); f.mu.Unlock() }()
	if f.wait {
		<-ctx.Done()
		return nil, ctx.Err()
	}
	if f.delay > 0 {
		select {
		case <-time.After(f.delay):
		case <-ctx.Done():
			return nil, ctx.Err()
		}
	}
	if f.err != nil {
		return nil, f.err
	}
	return &localai.InferenceResult{Status: "unverified", Response: json.RawMessage(`{"synthetic":true}`)}, nil
}
func (f *syntheticResearchService) Cancel(owner, task string) bool {
	if task != syntheticResearchTask {
		return false
	}
	return f.RetireOwner(owner)
}
func (f *syntheticResearchService) RetireOwner(owner string) bool {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.cancel == nil || owner != f.owner {
		return false
	}
	f.cancel()
	return true
}
func (f *syntheticResearchService) Close(ctx context.Context) error {
	f.mu.Lock()
	if f.cancel == nil {
		f.mu.Unlock()
		return nil
	}
	f.cancel()
	done := f.done
	f.mu.Unlock()
	select {
	case <-done:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

func researchTestApp(t *testing.T, f *syntheticResearchService, requests ...int) *App {
	t.Helper()
	original, db, _ := testApp(t)
	limits := original.limits
	if len(requests) > 0 {
		limits.Requests = requests[0]
		limits.HeavyRequests = min(limits.HeavyRequests, limits.Requests)
	}
	a, err := newWithResearch(db, original.secret, "synthetic-research", limits, f)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(a.Close)
	return a
}

func localResearchHTTP(a *App, method, path string, body []byte, cookie *http.Cookie, csrf string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, "http://127.0.0.1:8787"+path, bytes.NewReader(body))
	r.RemoteAddr = "127.0.0.1:23456"
	if cookie != nil {
		r.AddCookie(cookie)
	}
	if method != http.MethodGet {
		r.Header.Set("Origin", "http://127.0.0.1:8787")
		r.Header.Set("X-CSRF-Token", csrf)
	}
	w := httptest.NewRecorder()
	a.Handler().ServeHTTP(w, r)
	return w
}
func researchSession(t *testing.T, a *App) (*http.Cookie, string) {
	t.Helper()
	w := localResearchHTTP(a, http.MethodGet, "/api/session", nil, nil, "")
	view := decodeResponse[sessionResponse](t, w, 200)
	for _, cookie := range w.Result().Cookies() {
		if cookie.Name == cookieName {
			return cookie, view.CSRFToken
		}
	}
	t.Fatal("session cookie missing")
	return nil, ""
}

func TestResearchHTTPOutlivesServerTimeouts(t *testing.T) {
	fixture, err := os.ReadFile("../localai/testdata/synthetic-request.json")
	if err != nil {
		t.Fatal(err)
	}
	f := &syntheticResearchService{delay: 1500 * time.Millisecond}
	a := researchTestApp(t, f)
	srv := httptest.NewUnstartedServer(a.Handler())
	// Far shorter than the run, as production's 125/130 s are against ResearchDeadline.
	srv.Config.ReadTimeout, srv.Config.WriteTimeout = 400*time.Millisecond, 400*time.Millisecond
	srv.Start()
	t.Cleanup(srv.Close)
	served, err := http.Get(srv.URL + "/api/session")
	if err != nil {
		t.Fatal(err)
	}
	var view sessionResponse
	if err := json.NewDecoder(served.Body).Decode(&view); err != nil {
		t.Fatal(err)
	}
	_ = served.Body.Close()
	var cookie *http.Cookie
	for _, value := range served.Cookies() {
		if value.Name == cookieName {
			cookie = value
		}
	}
	if cookie == nil || view.CSRFToken == "" {
		t.Fatal("served session missing")
	}
	request, err := http.NewRequest(http.MethodPost, srv.URL+"/api/research/run", bytes.NewReader(fixture))
	if err != nil {
		t.Fatal(err)
	}
	request.Header.Set("Origin", srv.URL)
	request.Header.Set("X-CSRF-Token", view.CSRFToken)
	request.AddCookie(cookie)
	response, err := http.DefaultClient.Do(request)
	if err != nil {
		t.Fatalf("research response was cut by the server-wide timeouts: %v", err)
	}
	defer func() { _ = response.Body.Close() }()
	var result localai.InferenceResult
	if response.StatusCode != http.StatusOK || json.NewDecoder(response.Body).Decode(&result) != nil || result.Status != "unverified" {
		t.Fatalf("research did not outlive the server-wide timeouts: status %d", response.StatusCode)
	}
}

func TestResearchHTTPAdmissionAndLocalBoundary(t *testing.T) {
	fixture, err := os.ReadFile("../localai/testdata/synthetic-request.json")
	if err != nil {
		t.Fatal(err)
	}
	f := &syntheticResearchService{}
	a := researchTestApp(t, f)
	cookie, csrf := researchSession(t, a)
	capability := decodeResponse[map[string]any](t, localResearchHTTP(a, http.MethodGet, "/api/research/capabilities", nil, nil, ""), 200)
	if capability["available"] != true {
		t.Fatal("local capability unavailable")
	}
	decodeResponse[map[string]any](t, localResearchHTTP(a, http.MethodPost, "/api/research/run", fixture, cookie, "wrong"), 403)
	decodeResponse[map[string]any](t, localResearchHTTP(a, http.MethodPost, "/api/research/run", []byte(`{}`), cookie, csrf), 400)
	decodeResponse[map[string]any](t, localResearchHTTP(a, http.MethodPost, "/api/research/run", []byte(strings.Repeat("x", (256<<10)+1)), cookie, csrf), 400)
	result := decodeResponse[localai.InferenceResult](t, localResearchHTTP(a, http.MethodPost, "/api/research/run", fixture, cookie, csrf), 200)
	if result.Status != "unverified" || f.calls != 1 || f.owner != researchOwner(cookie.Value, csrf) {
		t.Fatal("research owner or admission mismatch")
	}
	a.budget.mu.Lock()
	working, heavy := a.budget.working, a.budget.heavy
	a.budget.mu.Unlock()
	if working != 0 || heavy != 0 {
		t.Fatal("research working reservation leaked")
	}
	r := httptest.NewRequest(http.MethodGet, "http://public.example:8787/api/research/capabilities", nil)
	r.RemoteAddr = "127.0.0.1:23456"
	w := httptest.NewRecorder()
	a.Handler().ServeHTTP(w, r)
	if w.Code != 403 {
		t.Fatal("configured app allowed public Host")
	}
	// An input that does not fit the model is a distinct, retryable outcome.
	f.err = fmt.Errorf("local model inference: %w", errors.Join(localai.ErrContextInsufficient, nil))
	failure := decodeResponse[map[string]any](t, localResearchHTTP(a, http.MethodPost, "/api/research/run", fixture, cookie, csrf), 413)
	if detail, ok := failure["error"].(map[string]any); !ok || detail["code"] != "research_context_insufficient" {
		t.Fatalf("context failure was not reported distinctly: %v", failure)
	}
	f.err = nil
	ordinary, _, _ := testApp(t)
	capability = decodeResponse[map[string]any](t, localResearchHTTP(ordinary, http.MethodGet, "/api/research/capabilities", nil, nil, ""), 200)
	if capability["available"] != false {
		t.Fatal("ordinary server exposed model capability")
	}
}

func TestResearchHTTPCancelAndIdentityMutationPreemptSessionGate(t *testing.T) {
	fixture, err := os.ReadFile("../localai/testdata/synthetic-request.json")
	if err != nil {
		t.Fatal(err)
	}
	for _, action := range []string{"cancel", "logout"} {
		t.Run(action, func(t *testing.T) {
			entered := make(chan struct{})
			f := &syntheticResearchService{wait: true, entered: entered}
			limit := 32
			if action == "cancel" {
				limit = 1
			}
			a := researchTestApp(t, f, limit)
			cookie, csrf := researchSession(t, a)
			otherCookie, otherCSRF := researchSession(t, a)
			finished := make(chan *httptest.ResponseRecorder, 1)
			go func() { finished <- localResearchHTTP(a, http.MethodPost, "/api/research/run", fixture, cookie, csrf) }()
			select {
			case <-entered:
			case <-time.After(3 * time.Second):
				t.Fatal("research did not start")
			}
			body := []byte(`{"task_id":"` + syntheticResearchTask + `"}`)
			for _, other := range []struct {
				cookie *http.Cookie
				csrf   string
			}{{otherCookie, otherCSRF}, {cookie, "wrong"}} {
				view := decodeResponse[map[string]any](t, localResearchHTTP(a, http.MethodDelete, "/api/research/run", body, other.cookie, other.csrf), 200)
				if view["cancellation_requested"] != false {
					t.Fatal("foreign cancellation accepted")
				}
			}
			wrongTask := []byte(`{"task_id":"11111111-1111-4111-8111-111111111111"}`)
			view := decodeResponse[map[string]any](t, localResearchHTTP(a, http.MethodDelete, "/api/research/run", wrongTask, cookie, csrf), 200)
			if view["cancellation_requested"] != false {
				t.Fatal("stale task cancelled current work")
			}
			if action == "cancel" {
				view = decodeResponse[map[string]any](t, localResearchHTTP(a, http.MethodDelete, "/api/research/run", body, cookie, csrf), 200)
				if view["cancellation_requested"] != true {
					t.Fatal("owner cancellation did not reach model")
				}
			} else {
				decodeResponse[sessionResponse](t, localResearchHTTP(a, http.MethodPost, "/api/auth/logout", []byte(`{}`), cookie, csrf), 200)
			}
			select {
			case response := <-finished:
				decodeResponse[map[string]any](t, response, 408)
				if len(response.Result().Cookies()) != 0 {
					t.Fatal("late model response overwrote session cookie")
				}
			case <-time.After(3 * time.Second):
				t.Fatal("cancellation waited on the occupied session gate")
			}
		})
	}
}
