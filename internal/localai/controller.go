// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

package localai

import (
	"bytes"
	"context"
	"encoding/hex"
	"encoding/json"
	"errors"
	"sync"
)

var ErrBusy = errors.New("local research is already active")
var ErrClosed = errors.New("local research controller is closed")

type researchJob struct {
	owner, task string
	cancel      context.CancelFunc
	done        chan struct{}
}

// Controller admits one research process at a time, without a waiting queue.
// Owners must be opaque session-generation IDs established by the application;
// this type does not authenticate callers or account for HTTP request buffers.
// Keep one controller for the entire local application, never one per request.
type Controller struct {
	mu      sync.Mutex
	cfg     Config
	active  *researchJob
	closed  bool
	execute func(context.Context, Config, []byte) (*InferenceResult, error)
}

func NewController(cfg Config) *Controller {
	return &Controller{cfg: cfg, execute: RunResearch}
}

// Run retains admission until execution and process cleanup have both returned.
// Cancellation never releases the slot early, even for an uncooperative worker.
func (c *Controller) Run(ctx context.Context, owner string, request []byte) (result *InferenceResult, err error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	if len(owner) != 64 {
		return nil, errors.New("local research requires an opaque owner generation")
	}
	identity, err := hex.DecodeString(owner)
	if err != nil || len(identity) != 32 {
		return nil, errors.New("local research requires an opaque owner generation")
	}
	if len(request) > requestLimit {
		return nil, errors.New("local model request exceeds its size limit")
	}
	c.mu.Lock()
	if c.execute == nil {
		c.mu.Unlock()
		return nil, errors.New("local research controller was not initialized")
	}
	if c.closed {
		c.mu.Unlock()
		return nil, ErrClosed
	}
	if c.active != nil {
		c.mu.Unlock()
		return nil, ErrBusy
	}
	ctx, cancel := context.WithCancel(ctx)
	job := &researchJob{owner: owner, cancel: cancel, done: make(chan struct{})}
	c.active = job
	c.mu.Unlock()
	defer func() {
		c.mu.Lock()
		err = errors.Join(err, ctx.Err())
		if err != nil && result != nil {
			clear(result.Response)
			result = nil
		}
		cancel()
		c.active = nil
		close(job.done)
		c.mu.Unlock()
	}()
	request = bytes.Clone(request)
	defer clear(request)
	if err := requestAllowed("/v1/chat/completions", request); err != nil {
		return nil, err
	}
	var value any
	if err := json.Unmarshal(request, &value); err != nil {
		return nil, errors.New("local research task could not be read")
	}
	task, ok := at(value, "response_format", "json_schema", "schema", "properties", "task_id", "const").(string)
	if !ok {
		return nil, errors.New("local research task is missing")
	}
	c.mu.Lock()
	job.task = task
	c.mu.Unlock()
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	return c.execute(ctx, c.cfg, request)
}

// Cancel affects only an exact owner-generation/task pair. A delayed cancellation
// for an old task cannot cancel a newer task belonging to the same generation.
// True means cancellation was requested, not that process cleanup has finished.
func (c *Controller) Cancel(owner, task string) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	if task == "" || c.active == nil || c.active.owner != owner || c.active.task != task {
		return false
	}
	c.active.cancel()
	return true
}

// RetireOwner is for an authenticated identity/workspace mutation, not an old
// per-task cancel request. It cancels whichever task still belongs to that exact
// generation; it neither waits for cleanup nor releases admission.
func (c *Controller) RetireOwner(owner string) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.active == nil || c.active.owner != owner {
		return false
	}
	c.active.cancel()
	return true
}

// ValidateResearchRequest exposes the same bounded wire validation used before
// process startup, allowing adapters to classify client errors without I/O.
func ValidateResearchRequest(request []byte) error {
	return requestAllowed("/v1/chat/completions", request)
}

// Close permanently stops admission and waits for active cleanup. A wait timeout
// does not reopen admission or claim that execution has stopped; call again to
// observe settlement. No application/session mutex should be held while waiting.
func (c *Controller) Close(ctx context.Context) error {
	c.mu.Lock()
	c.closed = true
	job := c.active
	if job != nil {
		job.cancel()
	}
	c.mu.Unlock()
	if job == nil {
		return nil
	}
	select {
	case <-job.done:
		return nil
	default:
	}
	select {
	case <-job.done:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}
