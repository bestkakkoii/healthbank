// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
package server

import (
	"context"
	"encoding/json"
	"github.com/bestkakkoii/healthbank/internal/config"
	"github.com/bestkakkoii/healthbank/internal/store"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	"github.com/bestkakkoii/healthbank/internal/lab"
	"github.com/bestkakkoii/healthbank/internal/nhi"
)

func TestReportStageGuard(t *testing.T) {
	s := &session{reportRevision: 3, fetched: "previous"}
	r := httptest.NewRequest("GET", "/api/reports?revision=3", nil)
	if !reportStageCurrent(r, s) {
		t.Fatal("current stage rejected")
	}
	ctx, cancel := context.WithCancel(r.Context())
	cancel()
	if reportStageCurrent(r.WithContext(ctx), s) {
		t.Fatal("cancelled stage")
	}
	s.reportRevision++
	if reportStageCurrent(r, s) || s.fetched != "previous" {
		t.Fatal("stale stage")
	}
}

func TestStageLostPrepareCancelAndRepeatedCommit(t *testing.T) {
	app, _, _ := testApp(t)
	browser := &browserFixture{app: app}
	browser.refresh(t)
	app.mu.Lock()
	s := app.sessions[browser.cookie.Value]
	app.mu.Unlock()
	s.mu.Lock()

	app.bindSubject(s, strings.Repeat("a", 64))
	s.mode = "official"
	s.fetched = "old"
	s.reportRevision = 7
	prepare := func() string {
		r := httptest.NewRequest("GET", "/api/reports?stage=1&revision=7", nil)
		w := httptest.NewRecorder()
		app.publishOfficialReport(w, r, s, nhi.Report{Records: []nhi.Record{{ItemName: "Synthetic", Result: "4", Unit: "demo"}}})
		if w.Code != 200 || s.fetched != "old" || s.reportRevision != 7 || s.staged == nil {
			t.Fatal("prepare changed live state")
		}
		return s.staged.id
	}
	original := s.memory
	s.memory = &sessionMemory{budget: &resourceBudget{}}
	w := httptest.NewRecorder()
	app.publishOfficialReport(w, httptest.NewRequest("GET", "/api/reports?stage=1&revision=7", nil), s, nhi.Report{Records: []nhi.Record{{ItemName: "Synthetic"}}})
	if w.Code < 400 || s.staged != nil || s.reportRevision != 7 || s.fetched != "old" {
		t.Fatal("failed reservation changed live state")
	}
	s.memory = original
	lost := prepare()
	id := prepare()
	commit := func(key string, cancelled bool) int {
		r := httptest.NewRequest("POST", "/api/reports/commit?revision=7", nil)
		r.Header.Set("X-Report-Stage", key)
		if cancelled {
			ctx, cancel := context.WithCancel(r.Context())
			cancel()
			r = r.WithContext(ctx)
		}
		w := httptest.NewRecorder()
		app.commitStagedReport(w, r, s)
		if w.Code == 200 {
			var result reportResponse
			if json.Unmarshal(w.Body.Bytes(), &result) != nil || result.CommittedSettings == nil || result.CommittedSettings.Revision != s.settings.Revision {
				return 500
			}
		}
		return w.Code
	}
	if commit(lost, false) == 200 || commit(id, true) == 200 || s.reportRevision != 7 || s.fetched != "old" {
		t.Fatal("stale or canceled commit published")
	}
	s.mu.Unlock()
	results := make(chan int, 8)
	for range 8 {
		go func() {
			s.mu.Lock()
			defer s.mu.Unlock()
			results <- commit(id, false)
		}()
	}
	for range 8 {
		if <-results != 200 {
			t.Fatal("concurrent retry failed")
		}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.reportRevision != 8 || len(s.raw) != 1 {
		t.Fatal("commit failed")
	}
	if commit(id, false) != 200 || s.reportRevision != 8 || s.staged != nil {
		t.Fatal("lost commit acknowledgement was not idempotent")
	}
}

func TestRapidAppearanceRevisions(t *testing.T) {
	app, _, _ := testApp(t)
	b := &browserFixture{app: app}
	b.refresh(t)
	decodeResponse[reportResponse](t, b.jsonRequest(t, "POST", "/api/reports/demo", map[string]any{}), 200)
	settings := b.refresh(t).Settings
	for _, scale := range []float64{1.1, 1.2, 1.5, 2, 1} {
		settings.FontScale = scale
		before := settings.Revision
		settings = decodeResponse[lab.Settings](t, b.jsonRequest(t, "PUT", "/api/settings", settingsPayload(settings)), 200)
		if settings.Revision != before+1 || settings.FontScale != scale {
			t.Fatal("lost size")
		}
	}
	for _, theme := range []string{"light", "system", "dark"} {
		settings.Theme = theme
		before := settings.Revision
		settings = decodeResponse[lab.Settings](t, b.jsonRequest(t, "PUT", "/api/settings", settingsPayload(settings)), 200)
		if settings.Revision != before+1 || settings.Theme != theme || settings.FontScale != 1 {
			t.Fatal("lost theme or size")
		}
	}
}

func TestSettingsAcrossApplicationRestart(t *testing.T) {
	dir := t.TempDir()
	run := func(save bool) lab.Settings {
		secret, err := config.Secret(dir)
		if err != nil {
			t.Fatal(err)
		}
		db, err := store.Open(context.Background(), store.Options{SQLitePath: filepath.Join(dir, "settings.sqlite")})
		if err != nil {
			t.Fatal(err)
		}
		defer db.Close()
		app, err := New(db, secret, "synthetic-test")
		if err != nil {
			t.Fatal(err)
		}
		defer app.Close()
		b := &browserFixture{app: app}
		b.refresh(t)
		attachVerifiedFixture(t, b, "SYNTHETIC_RESTART", nil)
		settings := b.refresh(t).Settings
		if save {
			settings.Theme = "dark"
			settings.FontScale = 1.5
			return decodeResponse[lab.Settings](t, b.jsonRequest(t, "PUT", "/api/settings", settingsPayload(settings)), 200)
		}
		return settings
	}
	saved := run(true)
	restored := run(false)
	if restored.Theme != "dark" || restored.FontScale != 1.5 || restored.Revision != saved.Revision {
		t.Fatal("settings did not survive restart")
	}
	t.Logf("PUT /api/settings, close app and store, reopen, new verified session GET /api/session: theme=%s scale=%g revision=%d", restored.Theme, restored.FontScale, restored.Revision)
}
