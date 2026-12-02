// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

package server

import (
	"errors"
	"net"
	"net/http"
	"net/netip"
	"strings"
)

// ValidateLocalAddress rejects DNS names and wildcard listeners before startup
// can create settings files. Local mode is an explicit operator choice, not
// proof of physical device location or protection against local privileged code.
func ValidateLocalAddress(address string) error {
	value, err := netip.ParseAddrPort(address)
	if err != nil || !value.Addr().IsLoopback() || value.Addr().Zone() != "" || value.Port() == 0 {
		return errors.New("local mode requires a literal loopback address and nonzero port (for example 127.0.0.1:8787)")
	}
	return nil
}

// LocalOnly rejects ordinary remote/proxied access and foreign browser origins.
// It does not trust forwarded headers to establish a local client identity.
func LocalOnly(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		deny := func() {
			w.Header().Set("Cache-Control", "no-store")
			http.Error(w, "本機模式只接受直接的本機連線。", http.StatusForbidden)
		}
		remote, _, err := net.SplitHostPort(r.RemoteAddr)
		ip, parseErr := netip.ParseAddr(remote)
		if err != nil || parseErr != nil || !ip.IsLoopback() || ip.Zone() != "" {
			deny()
			return
		}
		for key := range r.Header {
			name := strings.ToLower(key)
			if name == "forwarded" || name == "x-real-ip" || strings.HasPrefix(name, "x-forwarded-") {
				deny()
				return
			}
		}
		host, _, err := net.SplitHostPort(r.Host)
		if err != nil {
			deny()
			return
		}
		localIP, ipErr := netip.ParseAddr(host)
		if !strings.EqualFold(host, "localhost") && (ipErr != nil || !localIP.IsLoopback() || localIP.Zone() != "") {
			deny()
			return
		}
		scheme := "http://"
		if r.TLS != nil {
			scheme = "https://"
		}
		origins := r.Header.Values("Origin")
		if len(origins) > 1 || (len(origins) == 1 && origins[0] != scheme+r.Host) || r.Header.Get("Sec-Fetch-Site") == "cross-site" {
			deny()
			return
		}
		next.ServeHTTP(w, r)
	})
}
