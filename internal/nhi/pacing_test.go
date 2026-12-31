// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
package nhi

import (
	"net/http"
	"net/http/httptest"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestPacedSyntheticUpstream(t *testing.T) {
	var active atomic.Int32
	var mu sync.Mutex
	start := time.Now()
	var last time.Time
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if active.Add(1) != 1 {
			t.Error("overlap")
		}
		defer active.Add(-1)
		mu.Lock()
		defer mu.Unlock()
		now := time.Now()
		if now.Sub(last) < upstreamGap {
			t.Error("gap too short")
		}
		last = now
		t.Logf("%s %v active=%d", r.URL.Path, now.Sub(start), active.Load())
		time.Sleep(15 * time.Millisecond)
	}))
	defer srv.Close()
	c := &http.Client{Transport: &pacedTransport{base: &http.Transport{}, slot: make(chan struct{}, 1)}}
	defer c.CloseIdleConnections()
	var wg sync.WaitGroup
	for _, path := range []string{"/login", "/overview/labs", "/data/list", "/idle/list"} {
		wg.Go(func() {
			res, err := c.Get(srv.URL + path)
			if err != nil {
				t.Error(err)
				return
			}
			res.Body.Close()
		})
	}
	wg.Wait()
}
