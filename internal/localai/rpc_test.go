//go:build linux

// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

package localai

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"strings"
	"testing"
	"time"
)

func TestCitationGenerationBound(t *testing.T) {
	fixture, err := os.ReadFile("testdata/synthetic-request.json")
	if err != nil {
		t.Fatal(err)
	}
	for _, count := range []int{1, 2, 20} {
		for _, maximum := range []any{nil, "1", 0, 1, 2, 3, 20, 21, 1.5} {
			var request any
			if err := json.Unmarshal(fixture, &request); err != nil {
				t.Fatal(err)
			}
			citations := at(request, "response_format", "json_schema", "schema", "properties", "claims", "items", "properties", "citations").(map[string]any)
			refs := make([]string, count)
			for index := range refs {
				refs[index] = "sha256:" + strings.Repeat("a", 64) + "#/" + strings.Repeat("x", index+1)
			}
			citations["items"].(map[string]any)["enum"] = refs
			citations["maxItems"] = maximum
			encoded, err := json.Marshal(request)
			if err != nil {
				t.Fatal(err)
			}
			number, integer := maximum.(int)
			allowed := integer && (number == count || number == 20)
			if err := ValidateResearchRequest(encoded); (err == nil) != allowed {
				t.Fatalf("source count %d, maximum %v: allowed=%v, error=%v", count, maximum, allowed, err)
			}
		}
	}
}

func TestCitationReferenceLabels(t *testing.T) {
	fixture, err := os.ReadFile("testdata/synthetic-request.json")
	if err != nil {
		t.Fatal(err)
	}
	legacy := "sha256:" + strings.Repeat("a", 64) + "#/laboratory/records/0"
	for _, tc := range []struct {
		refs    []string
		allowed bool
	}{
		{[]string{"E1"}, true},
		{[]string{"E1", "E2"}, true},
		{[]string{"E1", "E2", "E3", "E4", "E5", "E6", "E7", "E8", "E9", "E10", "E11", "E12", "E13", "E14", "E15", "E16", "E17", "E18", "E19", "E20"}, true},
		{[]string{"E2"}, false},
		{[]string{"E2", "E1"}, false},
		{[]string{"E1", "E3"}, false},
		{[]string{"E0"}, false},
		{[]string{"e1"}, false},
		{[]string{"E01"}, false},
		{[]string{"E1", "E1"}, false},
		{[]string{"E1", legacy}, false},
		{[]string{legacy, "E2"}, false},
	} {
		var request any
		if err := json.Unmarshal(fixture, &request); err != nil {
			t.Fatal(err)
		}
		citations := at(request, "response_format", "json_schema", "schema", "properties", "claims", "items", "properties", "citations").(map[string]any)
		citations["items"].(map[string]any)["enum"] = tc.refs
		citations["maxItems"] = len(tc.refs)
		encoded, err := json.Marshal(request)
		if err != nil {
			t.Fatal(err)
		}
		if err := ValidateResearchRequest(encoded); (err == nil) != tc.allowed {
			t.Fatalf("labels %v: allowed=%v, error=%v", tc.refs, tc.allowed, err)
		}
	}
}

func TestInFlightRPCCancellation(t *testing.T) {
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
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	result := make(chan error, 1)
	go func() { _, err := runtime.Call(ctx, runtime.ID(), "/slots", nil); result <- err }()
	deadline := time.Now().Add(3 * time.Second)
	for {
		if _, err := os.Stat(cfg.Model + ".entered"); err == nil {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("RPC did not reach synthetic backend")
		}
		time.Sleep(5 * time.Millisecond)
	}
	if _, err := runtime.Call(context.Background(), runtime.ID(), "/slots", nil); err == nil || !strings.Contains(err.Error(), "already active") {
		t.Fatalf("overlapping operation accepted: %v", err)
	}
	cancel()
	select {
	case err := <-result:
		if !errors.Is(err, context.Canceled) {
			t.Fatalf("cancellation lost: %v", err)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("cancelled read did not finish")
	}
	if !runtime.Alive() {
		t.Fatal("request cancellation must not silently replace runtime")
	}
}

func TestResearchWireContract(t *testing.T) {
	fixture, err := os.ReadFile("testdata/synthetic-request.json")
	if err != nil {
		t.Fatal(err)
	}
	for _, path := range []string{"/apply-template", "/v1/chat/completions"} {
		if err := requestAllowed(path, fixture); err != nil {
			t.Fatal(err)
		}
	}
	for _, data := range []string{
		strings.Replace(string(fixture), `"model":`, `"tools":[],"model":`, 1),
		strings.Replace(string(fixture), `"model":`, `"model":"other","model":`, 1),
		strings.Replace(string(fixture), `"healthbank-local"`, `"remote-model"`, 1),
		strings.Replace(string(fixture), `"maxItems":20`, `"maxItems":999999`, 1),
		strings.Replace(string(fixture), `"uniqueItems":true`, `"$ref":"https://example.invalid/schema"`, 1),
	} {
		if data == string(fixture) {
			t.Fatal("fixture mutation did not apply")
		}
		if requestAllowed("/v1/chat/completions", []byte(data)) == nil {
			t.Fatal("unsupported model request accepted")
		}
	}
	for _, path := range []string{"/pull", "/props", "/slots?query=1", "https://example.invalid/", "/../tokenize"} {
		if requestAllowed(path, nil) == nil {
			t.Fatalf("operation accepted: %s", path)
		}
	}
	if requestAllowed("/tokenize", []byte(`{"content":[{"image_url":"https://example.invalid"}],"add_special":true,"parse_special":true}`)) == nil {
		t.Fatal("non-text tokenizer input accepted")
	}
}

func TestOwnedRPCBoundaries(t *testing.T) {
	for _, mode := range []string{"NORMAL", "REDIRECT", "OVERSIZE", "DUPLICATE"} {
		t.Run(mode, func(t *testing.T) {
			cfg := testConfig(t)
			if err := os.WriteFile(cfg.Model, []byte(mode), 0600); err != nil {
				t.Fatal(err)
			}
			cfg.ModelSHA256 = fileDigest(t, cfg.Model)
			runtime, err := Start(context.Background(), cfg)
			if err != nil {
				t.Fatal(err)
			}
			t.Cleanup(func() { _ = runtime.Close() })
			if _, err := runtime.Call(context.Background(), "wrong-lifetime", "/slots", nil); err == nil {
				t.Fatal("wrong lifetime accepted")
			}
			data, err := runtime.Call(context.Background(), runtime.ID(), "/slots", nil)
			if mode == "NORMAL" {
				if err != nil || string(data) != `{"synthetic":true}` {
					t.Fatalf("normal RPC failed: %v", err)
				}
			} else if err == nil || data != nil || strings.Contains(err.Error(), "SYNTHETIC-SECRET") {
				t.Fatalf("unsafe response was accepted or disclosed: %v", err)
			}
			ctx, cancel := context.WithCancel(context.Background())
			cancel()
			if _, err := runtime.Call(ctx, runtime.ID(), "/slots", nil); err == nil {
				t.Fatal("cancelled call accepted")
			}
			if err := runtime.Close(); err != nil {
				t.Fatal(err)
			}
			if _, err := runtime.Call(context.Background(), runtime.ID(), "/slots", nil); err == nil {
				t.Fatal("retired runtime accepted")
			}
		})
	}
}
