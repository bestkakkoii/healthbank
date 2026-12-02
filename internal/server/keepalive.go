// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT

package server

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/bestkakkoii/healthbank/internal/nhi"
)

// keepAlive renews the official login token once it is old enough. The browser
// calls it only while the page is in active use, so a pause in official reads
// (reading, comparing, choosing what to save) does not end the login. It reads
// no medical data and returns no personal content.
func (a *App) keepAlive(w http.ResponseWriter, r *http.Request, s *session) {
	if s.mode != "official" || s.official == nil || s.subject == "" {
		a.fail(w, r, 401, "login_required", "請先完成官方登入。")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()
	renewed, err := s.official.KeepAlive(ctx)
	if err != nil {
		if !a.requireCurrentSubject(w, r, s) {
			return
		}
		var upstream *nhi.Error
		if errors.As(err, &upstream) && upstream.Code == "SESSION_EXPIRED" {
			a.clearSession(s)
			if rotateErr := a.rotate(w, r, s); rotateErr != nil {
				a.fail(w, r, 500, "session_rotate", "連線已結束，請重新整理頁面。")
				return
			}
		}
		a.upstreamError(w, r, err)
		return
	}
	a.json(w, http.StatusOK, map[string]any{"status": "active", "renewed": renewed})
}
