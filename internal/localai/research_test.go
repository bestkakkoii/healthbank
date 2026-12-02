//go:build linux

// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

package localai

import (
	"context"
	"errors"
	"os"
	"testing"
	"time"
)

func TestResearchReservation(t *testing.T) {
	runtime, err := Start(context.Background(), testConfig(t))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = runtime.Close() })
	lease, err := runtime.BeginResearch(context.Background(), runtime.ID())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(lease.Close)
	for range 2 {
		if _, err := lease.Call(context.Background(), "/slots", nil); err != nil {
			t.Fatal(err)
		}
		if _, err := runtime.Call(context.Background(), runtime.ID(), "/slots", nil); err == nil {
			t.Fatal("unrelated call entered between research operations")
		}
	}
	lease.Close()
	lease.Close()
	if _, err := lease.Call(context.Background(), "/slots", nil); err == nil {
		t.Fatal("retired lease accepted")
	}
	if _, err := runtime.Call(context.Background(), runtime.ID(), "/slots", nil); err != nil {
		t.Fatal(err)
	}

	ctx, cancel := context.WithCancel(context.Background())
	abandoned, err := runtime.BeginResearch(ctx, runtime.ID())
	if err != nil {
		t.Fatal(err)
	}
	cancel()
	t.Cleanup(abandoned.Close)
	deadline := time.Now().Add(3 * time.Second)
	for {
		next, err := runtime.BeginResearch(context.Background(), runtime.ID())
		if err == nil {
			next.Close()
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("cancelled idle lease did not release runtime")
		}
		time.Sleep(5 * time.Millisecond)
	}
}

func TestResearchCloseCancelsActiveCall(t *testing.T) {
	cfg := testConfig(t)
	if err := os.WriteFile(cfg.Model, []byte("BLOCK"), 0600); err != nil {
		t.Fatal(err)
	}
	cfg.ModelSHA256 = fileDigest(t, cfg.Model)
	runtime, err := Start(context.Background(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = runtime.Close() })
	lease, err := runtime.BeginResearch(context.Background(), runtime.ID())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(lease.Close)
	result := make(chan error, 1)
	go func() { _, err := lease.Call(context.Background(), "/slots", nil); result <- err }()
	deadline := time.Now().Add(3 * time.Second)
	for {
		if _, err := os.Stat(cfg.Model + ".entered"); err == nil {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("call never entered backend")
		}
		time.Sleep(5 * time.Millisecond)
	}
	if _, err := lease.Call(context.Background(), "/slots", nil); err == nil {
		t.Fatal("parallel lease call accepted")
	}
	closed := make(chan struct{})
	go func() { lease.Close(); close(closed) }()
	select {
	case <-closed:
	case <-time.After(3 * time.Second):
		t.Fatal("close did not cancel active I/O")
	}
	if err := <-result; !errors.Is(err, context.Canceled) {
		t.Fatalf("unexpected result: %v", err)
	}
	if _, err := runtime.Call(context.Background(), runtime.ID(), "/tokenize", []byte(`{"content":"SYNTHETIC","add_special":true,"parse_special":true}`)); err != nil {
		t.Fatal(err)
	}
}
