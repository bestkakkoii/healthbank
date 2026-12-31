// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT

package nhi

import (
	"io"
	"net/http"
	"sync"
	"time"
)

const upstreamGap = 300 * time.Millisecond

type pacedTransport struct {
	base *http.Transport
	slot chan struct{}
	next time.Time
}

func (p *pacedTransport) CloseIdleConnections() { p.base.CloseIdleConnections() }
func (p *pacedTransport) RoundTrip(r *http.Request) (*http.Response, error) {
	ctx := r.Context()
	select {
	case p.slot <- struct{}{}:
	case <-ctx.Done():
		return nil, ctx.Err()
	}
	if delay := time.Until(p.next); delay > 0 {
		select {
		case <-time.After(delay):
		case <-ctx.Done():
			<-p.slot
			return nil, ctx.Err()
		}
	}
	release := sync.OnceFunc(func() { p.next = time.Now().Add(upstreamGap); <-p.slot })
	res, err := p.base.RoundTrip(r)
	if err != nil {
		release()
		return nil, err
	}
	res.Body = &pacedBody{res.Body, release}
	return res, nil
}

type pacedBody struct {
	io.ReadCloser
	release func()
}

func (b *pacedBody) Close() error { defer b.release(); return b.ReadCloser.Close() }
