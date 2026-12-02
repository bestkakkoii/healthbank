// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

package server

import (
	"net/http"
	"time"

	"github.com/bestkakkoii/healthbank/internal/lab"
	"github.com/bestkakkoii/healthbank/internal/nhi"
)

// reportStageLifetime is the adoption window of a laboratory candidate. The
// candidate is staged at the end of a background traversal that can take most of
// an hour, and the user may not be watching when it completes; a five-minute
// window (observed 2026-11-03) left adoption impossible. It matches the session's
// idle lifetime, so a candidate stays adoptable while its session can live, and
// keeps every other bound (one per session, shared memory budget, revocation).
const reportStageLifetime = sessionLifetime

// One candidate per session, charged together with the active raw report.
// All access holds the session lock. A stage never changes the active report,
// its revision, or persistent settings discovery.
type stagedLaboratory struct {
	id           string
	baseRevision uint64
	expires      time.Time
	raw          []lab.RawRecord
	query        *officialQueryMetadata
	fetched      string
	complete     bool
	warnings     []string
}

type stagedReportResponse struct {
	ID           string         `json:"id"`
	BaseRevision uint64         `json:"base_report_revision"`
	ExpiresAt    string         `json:"expires_at"`
	Report       reportResponse `json:"report"`
}

func (s *session) discardReportStage() {
	if s.stagedReport == nil {
		return
	}
	s.stagedReport = nil
	if s.memory != nil {
		_ = s.memory.replaceReports(s.raw)
	}
}

func (s *session) expireReportStage() {
	if s.stagedReport != nil && !time.Now().Before(s.stagedReport.expires) {
		s.discardReportStage()
	}
}

func (a *App) retainStagedReport(w http.ResponseWriter, r *http.Request, s *session, report nhi.Report) {
	if !a.requireCurrentSubject(w, r, s) {
		return
	}
	if r.Context().Err() != nil {
		a.subjectAdmissionError(w, r, s)
		return
	}
	id, err := randomToken()
	if err != nil {
		a.fail(w, r, 503, "random_unavailable", "無法建立檢驗暫存版本，原有報告保持不變。")
		return
	}
	// Normalize against a private settings copy: newly observed source names
	// must not enter the current catalog or SQL until the candidate is adopted.
	document, err := s.settings.Document()
	if err != nil {
		a.fail(w, r, 500, "settings_read", "無法讀取判讀設定。")
		return
	}
	settings, err := lab.DecodeSettings(document, s.settings.Revision)
	if err != nil {
		a.fail(w, r, 500, "settings_read", "無法讀取判讀設定。")
		return
	}
	next := &session{csrf: s.csrf, settings: settings}
	next.setOfficialReport(report)
	preview := a.currentResponse(next)
	if r.Context().Err() != nil {
		a.subjectAdmissionError(w, r, s)
		return
	}
	if !a.requireCurrentSubject(w, r, s) {
		return
	}
	if s.memory != nil && !s.memory.replaceReports(s.raw, next.raw) {
		a.resourceFailure(w, r, "retained_capacity", "目前資料保留容量不足以同時保留兩份檢驗；原有報告與暫存版本保持不變。")
		return
	}
	staged := &stagedLaboratory{id: id, baseRevision: s.reportRevision, expires: time.Now().Add(reportStageLifetime),
		raw: next.raw, query: next.officialQuery, fetched: next.fetched, complete: next.complete, warnings: next.warnings}
	s.stagedReport = staged
	a.json(w, http.StatusOK, stagedReportResponse{ID: id, BaseRevision: staged.baseRevision,
		ExpiresAt: staged.expires.UTC().Format(time.RFC3339Nano), Report: preview})
}

func (a *App) requestedReportStage(w http.ResponseWriter, r *http.Request, s *session) *stagedLaboratory {
	if s.mode != "official" || s.official == nil || !a.requireCurrentSubject(w, r, s) {
		if s.mode != "official" || s.official == nil {
			a.fail(w, r, 401, "login_required", "請先完成官方身分驗證。")
		}
		return nil
	}
	var input struct {
		ID string `json:"id"`
	}
	if err := decodeJSON(w, r, &input); err != nil || len(input.ID) != 64 {
		a.fail(w, r, 400, "report_stage_request", "檢驗暫存版本識別格式不符。")
		return nil
	}
	s.expireReportStage()
	staged := s.stagedReport
	if staged == nil || staged.id != input.ID || staged.baseRevision != s.reportRevision {
		a.fail(w, r, http.StatusConflict, "report_stage_changed", "檢驗暫存版本已到期或工作區已變更，未替換目前報告。")
		return nil
	}
	return staged
}

func (a *App) discardStagedReport(w http.ResponseWriter, r *http.Request, s *session) {
	if a.requestedReportStage(w, r, s) == nil {
		return
	}
	s.discardReportStage()
	a.json(w, http.StatusOK, map[string]string{"status": "discarded"})
}

func (a *App) commitStagedReport(w http.ResponseWriter, r *http.Request, s *session) {
	staged := a.requestedReportStage(w, r, s)
	if staged == nil {
		return
	}
	if r.Context().Err() != nil {
		a.subjectAdmissionError(w, r, s)
		return
	}
	if !a.admitReport(w, r, s, staged.raw) {
		return
	}
	s.raw, s.officialQuery, s.fetched, s.complete, s.warnings = staged.raw, staged.query, staged.fetched, staged.complete, staged.warnings
	s.cacheProvenance = nil
	s.reportRevision++
	a.finishOfficialReport(w, r, s)
}
