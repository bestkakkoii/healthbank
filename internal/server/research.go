// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

package server

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io"
	"net/http"
	"regexp"
	"runtime"
	"time"

	"github.com/bestkakkoii/healthbank/internal/config"
	"github.com/bestkakkoii/healthbank/internal/localai"
	"github.com/bestkakkoii/healthbank/internal/store"
)

type researchService interface {
	Run(context.Context, string, []byte) (*localai.InferenceResult, error)
	Cancel(string, string) bool
	RetireOwner(string) bool
	Close(context.Context) error
}

// NewLocalWithResearch enables only an explicitly configured device-local
// controller. Handler itself enforces LocalOnly, even if a caller forgets the
// wrapper. No executable/model path can be supplied by an HTTP request.
func NewLocalWithResearch(db *store.Store, secret []byte, version string, cfg localai.Config) (*App, error) {
	if runtime.GOOS != "linux" {
		return nil, errors.New("local research currently requires Linux")
	}
	limits, err := config.LoadResourceLimits()
	if err != nil {
		return nil, err
	}
	return newWithResearch(db, secret, version, limits, localai.NewController(cfg))
}

// researchResponseMargin covers model cleanup and writing the result after the
// research deadline itself has been reached.
const researchResponseMargin = 15 * time.Second

// extendResearchDeadlines lifts the server-wide read/write timeouts for one local
// research response only. Those timeouts keep protecting every other request,
// including the public serve path; without the lift a run longer than them would
// be cancelled by the connection's background read and its response cut off.
func extendResearchDeadlines(w http.ResponseWriter) error {
	controller := http.NewResponseController(w)
	deadline := time.Now().Add(localai.ResearchDeadline + researchResponseMargin)
	for _, set := range []func(time.Time) error{controller.SetReadDeadline, controller.SetWriteDeadline} {
		// httptest recorders cannot carry deadlines; a served connection always can
		// (covered by TestResearchHTTPOutlivesServerTimeouts).
		if err := set(deadline); err != nil && !errors.Is(err, http.ErrNotSupported) {
			return err
		}
	}
	return nil
}

func researchOwner(cookie, csrf string) string {
	digest := sha256.Sum256([]byte(cookie + "\x00" + csrf))
	return hex.EncodeToString(digest[:])
}

func (a *App) researchCapabilities(w http.ResponseWriter, r *http.Request) {
	a.json(w, http.StatusOK, map[string]any{"available": a.research != nil, "model": "healthbank-local", "schema": "healthbank.local-research.v1"})
}

func (a *App) runResearch(w http.ResponseWriter, r *http.Request, _ *session) {
	if a.research == nil {
		a.fail(w, r, 404, "research_unavailable", "此執行模式未啟用本機研究。")
		return
	}
	if len(r.Header.Values("X-CSRF-Token")) != 1 {
		a.fail(w, r, 403, "csrf_mismatch", "請從目前的本機頁面操作。")
		return
	}
	cookie, err := r.Cookie(cookieName)
	if err != nil {
		a.fail(w, r, 409, "session_changed", "目前連線無法確認，未啟動模型。")
		return
	}
	// Reserve bounded application buffers, not the model process's RSS.
	release, ok := a.budget.acquireWorking(8<<20, true)
	if !ok {
		a.resourceFailure(w, r, "research_capacity", "目前沒有足夠的研究處理容量。")
		return
	}
	defer release()
	r.Body = http.MaxBytesReader(w, r.Body, 256<<10)
	request, err := io.ReadAll(r.Body)
	defer clear(request)
	if err != nil || localai.ValidateResearchRequest(request) != nil {
		a.fail(w, r, 400, "research_request_invalid", "研究請求格式或容量不符，未啟動模型。")
		return
	}
	if err := extendResearchDeadlines(w); err != nil {
		a.fail(w, r, 500, "research_unavailable", "無法延長本機研究的連線期限，未啟動模型。")
		return
	}
	result, err := a.research.Run(r.Context(), researchOwner(cookie.Value, r.Header.Get("X-CSRF-Token")), request)
	if err == nil && result == nil {
		err = errors.New("local research returned no result")
	}
	if err != nil {
		switch {
		case errors.Is(err, localai.ErrBusy):
			a.fail(w, r, 409, "research_busy", "前一項研究尚未清理完成，請稍後再試。")
		case errors.Is(err, context.DeadlineExceeded):
			a.fail(w, r, 504, "research_timeout", "本機研究已逾時，未採用回答。")
		case errors.Is(err, context.Canceled):
			a.fail(w, r, 408, "research_cancelled", "本機研究已取消，未採用回答。")
		case errors.Is(err, localai.ErrClosed):
			a.fail(w, r, 503, "research_closed", "本機研究服務已關閉。")
		case errors.Is(err, localai.ErrContextInsufficient):
			a.fail(w, r, 413, "research_context_insufficient", "選取的資料超過本機模型可處理的長度，未執行推論。")
		default:
			a.fail(w, r, 502, "research_failed", "本機模型未完成有效回答或清理失敗，未採用結果。")
		}
		return
	}
	defer clear(result.Response)
	if r.Context().Err() != nil {
		a.fail(w, r, 408, "research_cancelled", "本機研究已取消，未採用回答。")
		return
	}
	a.json(w, http.StatusOK, result)
}

var researchTaskPattern = regexp.MustCompile(`^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$`)

// Cancellation deliberately does not wait on the session gate held by Run.
// The active controller's owner/task capability must match the current cookie
// and CSRF generation; no session state is read without its owning lock.
func (a *App) cancelResearch(w http.ResponseWriter, r *http.Request) {
	if a.research == nil {
		a.fail(w, r, 404, "research_unavailable", "此執行模式未啟用本機研究。")
		return
	}
	select {
	case a.researchControls <- struct{}{}:
		defer func() { <-a.researchControls }()
	default:
		a.resourceFailure(w, r, "request_capacity", "目前請求較多，請稍後再試。")
		return
	}
	if !samePackageOrigin(r) || len(r.Header.Values("X-CSRF-Token")) != 1 || r.Header.Get("X-CSRF-Token") == "" {
		a.fail(w, r, 403, "csrf_mismatch", "請從目前的本機頁面操作。")
		return
	}
	cookie, err := r.Cookie(cookieName)
	if err != nil {
		a.fail(w, r, 409, "session_changed", "目前連線無法確認。")
		return
	}
	a.mu.Lock()
	s := a.sessions[cookie.Value]
	current := s != nil && time.Since(s.touched) <= s.idleLifetime()
	a.mu.Unlock()
	if !current {
		a.fail(w, r, 409, "session_changed", "連線已更換，未取消其他研究。")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 2048)
	var input struct {
		TaskID string `json:"task_id"`
	}
	if decodeJSON(w, r, &input) != nil || !researchTaskPattern.MatchString(input.TaskID) {
		a.fail(w, r, 400, "research_task_invalid", "研究任務識別不符。")
		return
	}
	requested := a.research.Cancel(researchOwner(cookie.Value, r.Header.Get("X-CSRF-Token")), input.TaskID)
	a.json(w, http.StatusOK, map[string]any{"cancellation_requested": requested})
}
