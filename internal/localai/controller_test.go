// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

package localai

import (
	"context"
	"errors"
	"os"
	"strings"
	"testing"
	"time"
)

func TestControllerRetainsAdmissionThroughCancellationAndCleanup(t *testing.T) {
	t.Run("task", func(t *testing.T) { exerciseControllerCancellation(t, false) })
	t.Run("owner retirement", func(t *testing.T) { exerciseControllerCancellation(t, true) })
}

func exerciseControllerCancellation(t *testing.T, retire bool) {
	request, err := os.ReadFile("testdata/synthetic-request.json")
	if err != nil {
		t.Fatal(err)
	}
	owner, other := strings.Repeat("1", 64), strings.Repeat("2", 64)
	task := "509af714-aea3-491c-ab65-dce178c53961"
	entered, cancelled, release := make(chan struct{}), make(chan struct{}), make(chan struct{})
	c := NewController(Config{})
	c.execute = func(ctx context.Context, _ Config, _ []byte) (*InferenceResult, error) {
		close(entered)
		<-ctx.Done()
		close(cancelled)
		<-release // Deliberately model slow/uncooperative cleanup.
		return &InferenceResult{Response: []byte(`{"synthetic":true}`)}, nil
	}
	result := make(chan error, 1)
	go func() {
		value, err := c.Run(context.Background(), owner, request)
		if value != nil {
			result <- errors.New("late response published")
			return
		}
		result <- err
	}()
	select {
	case <-entered:
	case <-time.After(3 * time.Second):
		t.Fatal("worker never entered")
	}
	if c.Cancel(other, task) || c.Cancel(owner, "old-task") || c.RetireOwner(other) {
		t.Fatal("foreign/stale cancellation accepted")
	}
	if _, err := c.Run(context.Background(), other, request); !errors.Is(err, ErrBusy) {
		t.Fatalf("overlap accepted: %v", err)
	}
	requested := false
	if retire {
		requested = c.RetireOwner(owner)
	} else {
		requested = c.Cancel(owner, task)
	}
	if !requested {
		t.Fatal("owner cancellation rejected")
	}
	select {
	case <-cancelled:
	case <-time.After(3 * time.Second):
		t.Fatal("cancellation not delivered")
	}
	if _, err := c.Run(context.Background(), owner, request); !errors.Is(err, ErrBusy) {
		t.Fatal("slot released before cleanup")
	}
	close(release)
	if err := <-result; !errors.Is(err, context.Canceled) {
		t.Fatalf("late success accepted: %v", err)
	}
	c.execute = func(context.Context, Config, []byte) (*InferenceResult, error) {
		return &InferenceResult{Status: "unverified"}, nil
	}
	if value, err := c.Run(context.Background(), owner, request); err != nil || value == nil {
		t.Fatalf("completed cleanup did not release admission: %v", err)
	}
	if err := c.Close(context.Background()); err != nil {
		t.Fatal(err)
	}
	if _, err := c.Run(context.Background(), owner, request); !errors.Is(err, ErrClosed) {
		t.Fatal("closed controller accepted a task")
	}
}

func TestControllerCloseTimeoutDoesNotInventSettlement(t *testing.T) {
	request, err := os.ReadFile("testdata/synthetic-request.json")
	if err != nil {
		t.Fatal(err)
	}
	owner := strings.Repeat("1", 64)
	entered, release := make(chan struct{}), make(chan struct{})
	c := NewController(Config{})
	c.execute = func(context.Context, Config, []byte) (*InferenceResult, error) {
		close(entered)
		<-release
		return nil, nil
	}
	settled := make(chan struct{})
	go func() { _, _ = c.Run(context.Background(), owner, request); close(settled) }()
	select {
	case <-entered:
	case <-time.After(3 * time.Second):
		t.Fatal("worker never entered")
	}
	wait, cancel := context.WithCancel(context.Background())
	cancel()
	if err := c.Close(wait); !errors.Is(err, context.Canceled) {
		t.Fatalf("cleanup falsely reported settled: %v", err)
	}
	if _, err := c.Run(context.Background(), owner, request); !errors.Is(err, ErrClosed) {
		t.Fatal("timed-out close reopened admission")
	}
	close(release)
	if err := c.Close(context.Background()); err != nil {
		t.Fatal(err)
	}
	<-settled
	if err := c.Close(context.Background()); err != nil {
		t.Fatal(err)
	}
}
