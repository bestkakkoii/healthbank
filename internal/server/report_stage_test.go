// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

package server

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/bestkakkoii/healthbank/internal/lab"
	"github.com/bestkakkoii/healthbank/internal/nhi"
)

func TestReportStageHTTPIdentityAndCSRFGuards(t *testing.T) {
	a, _, _ := testApp(t)
	owner := &browserFixture{app: a}
	s, _ := cacheVerifiedFixture(t, owner, "SYNTHETIC_STAGE_OWNER")
	preview := decodeStageFixture(t, stageSyntheticReport(t, a, s))
	other := &browserFixture{app: a}
	otherSession, _ := cacheVerifiedFixture(t, other, "SYNTHETIC_STAGE_OTHER")
	decodeResponse[map[string]any](t, other.jsonRequest(t, http.MethodPost, "/api/reports/stage/commit", map[string]string{"id": preview.ID}), http.StatusConflict)
	if otherSession.raw != nil || s.stagedReport == nil {
		t.Fatal("cross-session commit modified a report")
	}
	for _, endpoint := range []string{"/api/reports/stage", "/api/reports/stage/commit"} {
		response := owner.request(http.MethodPost, endpoint, bytes.NewBufferString(`{"id":"`+preview.ID+`"}`), "application/json", "wrong")
		if response.Code != http.StatusForbidden {
			t.Fatalf("%s bypassed CSRF: %d", endpoint, response.Code)
		}
	}
	anonymous := &browserFixture{app: a}
	anonymous.refresh(t)
	decodeResponse[map[string]any](t, anonymous.jsonRequest(t, http.MethodPost, "/api/reports/stage", map[string]any{}), http.StatusUnauthorized)
	decodeResponse[map[string]any](t, owner.jsonRequest(t, http.MethodPost, "/api/reports/stage/commit", map[string]string{"id": preview.ID, "extra": "rejected"}), http.StatusBadRequest)
	if s.stagedReport == nil {
		t.Fatal("invalid mutation consumed candidate")
	}
}

// retainStagedReport is exercised after synthetic upstream acquisition; this
// helper deliberately does not claim to exercise HTTP middleware for staging.
func decodeStageFixture(t *testing.T, response *httptest.ResponseRecorder) stagedReportResponse {
	t.Helper()
	if response.Code != http.StatusOK {
		t.Fatalf("stage status %d: %s", response.Code, response.Body.String())
	}
	var value stagedReportResponse
	if err := json.Unmarshal(response.Body.Bytes(), &value); err != nil {
		t.Fatal(err)
	}
	return value
}

func stageSyntheticReport(t *testing.T, a *App, s *session) *httptest.ResponseRecorder {
	t.Helper()
	r := httptest.NewRequest(http.MethodPost, "https://healthbank.test/api/reports/stage", nil)
	w := httptest.NewRecorder()
	s.mu.Lock()
	defer s.mu.Unlock()
	row := nhi.Record{ItemName: "SYNTHETIC_STAGE", Result: "17.000000000000000001", Unit: "synthetic", CheckDate: "115/01/02"}
	a.retainStagedReport(w, r, s, nhi.Report{Records: []nhi.Record{row, row}, ReportedCount: 2,
		Mode: nhi.QueryModeAllHistory, StartDate: "1912-01-01", EndDate: "2026-10-29"})
	return w
}

func TestReportStagePreservesActiveUntilExplicitCommit(t *testing.T) {
	a, db, _ := testApp(t)
	b := &browserFixture{app: a}
	s, _ := cacheVerifiedFixture(t, b, "SYNTHETIC_REPORT_STAGE")
	s.raw = []lab.RawRecord{{ItemName: "ALT", Result: "SYNTHETIC_OLD"}}
	if !s.memory.replaceReports(s.raw) {
		t.Fatal("fixture admission")
	}
	beforeMemory, beforeRevision := s.memory.reports, s.reportRevision
	preview := decodeStageFixture(t, stageSyntheticReport(t, a, s))
	if s.raw[0].Result != "SYNTHETIC_OLD" || s.reportRevision != beforeRevision || len(s.settings.Known) != 0 {
		t.Fatal("staging changed active report or discovered settings")
	}
	if len(preview.Report.Records) != 2 || preview.Report.Records[0].Result != "17.000000000000000001" || s.memory.reports <= beforeMemory {
		t.Fatal("candidate lost duplicate precision or escaped shared accounting")
	}
	noPersistentProfiles(t, db)
	current := decodeResponse[reportResponse](t, b.request(http.MethodGet, "/api/reports/current", nil, "", ""), http.StatusOK)
	if current.Records[0].Result != "SYNTHETIC_OLD" {
		t.Fatal("current read exposed candidate")
	}
	committed := decodeResponse[reportResponse](t, b.jsonRequest(t, http.MethodPost, "/api/reports/stage/commit", map[string]string{"id": preview.ID}), http.StatusOK)
	if len(committed.Records) != 2 || s.stagedReport != nil || s.reportRevision != beforeRevision+1 || committed.SessionToken != b.csrf {
		t.Fatal("commit failed to replace exactly one version while preserving identity")
	}
	decodeResponse[map[string]any](t, b.jsonRequest(t, http.MethodPost, "/api/reports/stage/commit", map[string]string{"id": preview.ID}), http.StatusConflict)
}

func TestReportStageStaysAdoptableAfterTheTraversalEnds(t *testing.T) {
	// A background refresh stages the candidate only after its long source
	// traversal; the user may return minutes later. Six minutes after staging
	// (beyond the former five-minute window) the candidate must still commit.
	a, _, _ := testApp(t)
	b := &browserFixture{app: a}
	s, _ := cacheVerifiedFixture(t, b, "SYNTHETIC_REPORT_STAGE_WINDOW")
	preview := decodeStageFixture(t, stageSyntheticReport(t, a, s))
	s.mu.Lock()
	s.stagedReport.expires = s.stagedReport.expires.Add(-6 * time.Minute)
	s.mu.Unlock()
	committed := decodeResponse[reportResponse](t, b.jsonRequest(t, http.MethodPost, "/api/reports/stage/commit", map[string]string{"id": preview.ID}), http.StatusOK)
	if len(committed.Records) != 2 || s.stagedReport != nil {
		t.Fatal("a candidate staged six minutes ago was not adoptable")
	}
}

func TestReportStageRejectsWrongGenerationExpiryAndClear(t *testing.T) {
	a, _, _ := testApp(t)
	b := &browserFixture{app: a}
	s, key := cacheVerifiedFixture(t, b, "SYNTHETIC_REPORT_STAGE_CLEAR")
	first := decodeStageFixture(t, stageSyntheticReport(t, a, s))
	second := decodeStageFixture(t, stageSyntheticReport(t, a, s))
	decodeResponse[map[string]any](t, b.jsonRequest(t, http.MethodDelete, "/api/reports/stage", map[string]string{"id": first.ID}), http.StatusConflict)
	if s.stagedReport.id != second.ID {
		t.Fatal("old tab discarded newer candidate")
	}
	s.stagedReport.expires = time.Now().Add(-time.Second)
	decodeResponse[map[string]any](t, b.jsonRequest(t, http.MethodPost, "/api/reports/stage/commit", map[string]string{"id": second.ID}), http.StatusConflict)
	if s.stagedReport != nil || s.memory.reports != 0 {
		t.Fatal("expired candidate retained accounting")
	}
	third := decodeStageFixture(t, stageSyntheticReport(t, a, s))
	decodeResponse[map[string]string](t, b.jsonRequest(t, http.MethodDelete, "/api/reports/cache", map[string]string{"expected_profile_key": key, "scope": "cache_only"}), http.StatusOK)
	decodeResponse[map[string]any](t, b.jsonRequest(t, http.MethodPost, "/api/reports/stage/commit", map[string]string{"id": third.ID}), http.StatusConflict)
	if s.stagedReport != nil || s.memory.reports != 0 {
		t.Fatal("clear retained candidate")
	}
}

func TestReportStageCapacityFailurePreservesPriorCandidate(t *testing.T) {
	a, _, _ := testApp(t)
	b := &browserFixture{app: a}
	s, _ := cacheVerifiedFixture(t, b, "SYNTHETIC_REPORT_STAGE_CAPACITY")
	first := decodeStageFixture(t, stageSyntheticReport(t, a, s))
	before := s.memory.reports
	a.budget.mu.Lock()
	a.budget.limits.SessionBytes = before
	a.budget.mu.Unlock()
	s.mu.Lock()
	w := httptest.NewRecorder()
	a.retainStagedReport(w, httptest.NewRequest(http.MethodPost, "https://healthbank.test/api/reports/stage", nil), s,
		nhi.Report{Records: make([]nhi.Record, 10), ReportedCount: 10})
	s.mu.Unlock()
	if w.Code != http.StatusServiceUnavailable || s.stagedReport.id != first.ID || s.memory.reports != before {
		t.Fatal("capacity rejection replaced previous candidate or its reservation")
	}
	decodeResponse[map[string]string](t, b.jsonRequest(t, http.MethodDelete, "/api/reports/stage", map[string]string{"id": first.ID}), http.StatusOK)
	if s.memory.reports != 0 {
		t.Fatal("discard leaked reservation")
	}
}
