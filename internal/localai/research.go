// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

package localai

import (
	"context"
	"errors"
	"sync"
	"time"
)

// ResearchDeadline bounds one research run end to end: model startup (also capped
// by StartupDeadline), template and token preflight, and inference. Output is
// capped at 1,024 tokens, so the bound is finite: CPU-only Qwen3.5-4B runs on a
// 2015 laptop measured 90–120 s and its worst case (1,024 tokens at ~4 tok/s plus
// prompt and startup) is about 5 minutes. 120 seconds failed such devices at the
// margin. Cancellation stays immediate; this only limits an unattended run.
const ResearchDeadline = 300 * time.Second

// ResearchLease reserves one exact runtime across template/tokenizer checks and
// inference. It contains no identity or source data. Callers must Close it; the
// shared ResearchDeadline also retires abandoned leases. There is no queue.
type ResearchLease struct {
	runtime      *Runtime
	ctx          context.Context
	cancel       context.CancelFunc
	stopLifetime func() bool
	mu           sync.Mutex
	closed       bool
}

func (r *Runtime) BeginResearch(ctx context.Context, runtimeID string) (*ResearchLease, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	if runtimeID != r.id || !r.Alive() || r.lifetime.Err() != nil {
		return nil, errors.New("local model lifetime is no longer valid")
	}
	select {
	case r.gate <- struct{}{}:
	default:
		return nil, errors.New("local model operation already active")
	}
	lifetime, cancel := context.WithTimeout(ctx, ResearchDeadline)
	lease := &ResearchLease{runtime: r, ctx: lifetime, cancel: cancel}
	lease.stopLifetime = context.AfterFunc(r.lifetime, cancel)
	go func() { <-lifetime.Done(); lease.Close() }()
	return lease, nil
}

// Call rejects concurrent operations even within a lease. Cancellation of an
// individual request does not extend the research deadline or release its slot.
func (l *ResearchLease) Call(ctx context.Context, path string, data []byte) ([]byte, error) {
	if !l.mu.TryLock() {
		return nil, errors.New("local model research operation already active")
	}
	defer l.mu.Unlock()
	if l.closed {
		return nil, errors.New("local model research lease is closed")
	}
	if err := l.ctx.Err(); err != nil {
		return nil, err
	}
	callCtx, cancel := context.WithCancel(ctx)
	defer cancel()
	stop := context.AfterFunc(l.ctx, cancel)
	defer stop()
	result, err := l.runtime.call(callCtx, path, data)
	if lifetimeErr := l.ctx.Err(); lifetimeErr != nil {
		clear(result)
		return nil, lifetimeErr
	}
	return result, err
}

// Close cancels an in-flight call and waits for its I/O to settle before making
// the runtime available again. Repeated or concurrent Close calls are safe.
func (l *ResearchLease) Close() {
	l.cancel()
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.closed {
		return
	}
	l.closed = true
	l.stopLifetime()
	<-l.runtime.gate
}
