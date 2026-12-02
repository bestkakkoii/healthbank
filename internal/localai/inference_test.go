//go:build linux

// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

package localai

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"os"
	"strings"
	"testing"
)

func TestSingleResearchLifecycleAndCapacity(t *testing.T) {
	request, err := os.ReadFile("testdata/synthetic-request.json")
	if err != nil {
		t.Fatal(err)
	}
	for _, mode := range []string{"INFER", "INFER_FULL"} {
		t.Run(mode, func(t *testing.T) {
			cfg := testConfig(t)
			if err := os.WriteFile(cfg.Model, []byte(mode), 0600); err != nil {
				t.Fatal(err)
			}
			cfg.ModelSHA256 = fileDigest(t, cfg.Model)
			cfg.BinarySHA256 = strings.ToUpper(cfg.BinarySHA256)
			cfg.ModelSHA256 = strings.ToUpper(cfg.ModelSHA256)
			temp := t.TempDir()
			t.Setenv("TMPDIR", temp)
			result, err := RunResearch(context.Background(), cfg, request)
			if mode == "INFER_FULL" {
				if err == nil || result != nil {
					t.Fatal("full context accepted")
				}
				if _, err := os.Stat(cfg.Model + ".inferred"); !os.IsNotExist(err) {
					t.Fatal("inference started despite insufficient capacity")
				}
			} else {
				if err != nil {
					t.Fatal(err)
				}
				digest := sha256.Sum256(request)
				if result.Status != "unverified" || result.RequestSHA256 != hex.EncodeToString(digest[:]) || result.PromptTokens != 3 || result.OutputTokens != 1024 || result.ContextTokens != 2048 {
					t.Fatal("result receipt mismatch")
				}
				if result.Schema != "healthbank.local-research.v1" || result.BinarySHA256 != strings.ToLower(cfg.BinarySHA256) || result.ModelSHA256 != strings.ToLower(cfg.ModelSHA256) || result.Threads != cfg.Threads {
					t.Fatal("verified artifact provenance missing or noncanonical")
				}
				encoded, err := json.Marshal(result)
				if err != nil {
					t.Fatal(err)
				}
				for _, path := range []string{cfg.Binary, cfg.Model, temp} {
					if bytes.Contains(encoded, []byte(path)) {
						t.Fatal("device-local path exposed in result")
					}
				}
			}
			entries, err := os.ReadDir(temp)
			if err != nil || len(entries) != 0 {
				t.Fatal("owned authentication files retained")
			}
		})
	}
}

func TestResearchAnswerRejection(t *testing.T) {
	request, err := os.ReadFile("testdata/synthetic-request.json")
	if err != nil {
		t.Fatal(err)
	}
	var source any
	if err := json.Unmarshal(request, &source); err != nil {
		t.Fatal(err)
	}
	properties := at(source, "response_format", "json_schema", "schema", "properties")
	task := at(properties, "task_id", "const")
	refs := at(properties, "claims", "items", "properties", "citations", "items", "enum").([]any)
	for _, mode := range []string{"valid", "wrong-task", "duplicate-reference", "unknown-reference", "extra-answer-field", "empty-answer", "tool", "partial", "duplicate-key"} {
		t.Run(mode, func(t *testing.T) {
			claim := map[string]any{"text": "SYNTHETIC CLAIM — UNVERIFIED", "citations": []any{refs[0]}}
			answer := map[string]any{"task_id": task, "claims": []any{claim}, "unknowns": []string{}}
			switch mode {
			case "wrong-task":
				answer["task_id"] = "other"
			case "duplicate-reference":
				claim["citations"] = []any{refs[0], refs[0]}
			case "unknown-reference":
				claim["citations"] = []string{"not-selected"}
			case "extra-answer-field":
				answer["status"] = "verified"
			case "empty-answer":
				answer["claims"] = []any{}
			}
			content, _ := json.Marshal(answer)
			if mode == "duplicate-key" {
				content = []byte(`{"task_id":"x","task_id":"y","claims":[],"unknowns":[]}`)
			}
			message := map[string]any{"role": "assistant", "content": string(content)}
			if mode == "tool" {
				message["tool_calls"] = nil
			}
			choice := map[string]any{"index": 0, "finish_reason": "stop", "message": message}
			if mode == "partial" {
				choice["finish_reason"] = "length"
			}
			response, _ := json.Marshal(map[string]any{"model": "healthbank-local", "choices": []any{choice}})
			err := checkResearchResponse(request, response)
			if (err == nil) != (mode == "valid") {
				t.Fatalf("validation mismatch: %v", err)
			}
			expected := map[string]string{
				"wrong-task": "task", "duplicate-reference": "citation_duplicate", "unknown-reference": "citation_unselected",
				"extra-answer-field": "answer_fields", "empty-answer": "answer_collections",
				"tool": "tool_call", "partial": "completion", "duplicate-key": "answer_json",
			}
			if mode != "valid" && err.Error() != "local model answer rejected: "+expected[mode] {
				t.Fatalf("wrong safe rejection category: %v", err)
			}
		})
	}
}
