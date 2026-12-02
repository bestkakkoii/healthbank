// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestLocalResearchRejectsUnsafeInputsWithoutApplicationState(t *testing.T) {
	dir := t.TempDir()
	t.Setenv("HEALTHBANK_DATA_DIR", filepath.Join(dir, "must-not-create"))
	t.Setenv("HEALTHBANK_DB_DRIVER", "invalid-must-not-load")
	configPath, requestPath, outputPath := filepath.Join(dir, "config.json"), filepath.Join(dir, "request.json"), filepath.Join(dir, "result.json")
	if err := os.WriteFile(requestPath, []byte(`{"unsupported":true}`), 0600); err != nil {
		t.Fatal(err)
	}
	for _, data := range []string{`{"binary":"one","binary":"two"}`, `{"binary":"one","Binary":"two"}`, `{"remote_url":"https://example.invalid"}`, `{} {}`} {
		if err := os.WriteFile(configPath, []byte(data), 0600); err != nil {
			t.Fatal(err)
		}
		if _, err := readResearchConfig(configPath); err == nil {
			t.Fatal("invalid configuration accepted")
		}
	}
	if err := os.WriteFile(configPath, []byte(`{"binary":"/synthetic","model":"/synthetic","binary_sha256":"synthetic","model_sha256":"synthetic","context_tokens":2048,"threads":2}`), 0600); err != nil {
		t.Fatal(err)
	}
	if err := run([]string{"local-research", configPath, requestPath, outputPath}); err == nil || !strings.Contains(err.Error(), "local model request") {
		t.Fatalf("unexpected dispatch result: %v", err)
	}
	if _, err := os.Stat(filepath.Join(dir, "must-not-create")); !os.IsNotExist(err) {
		t.Fatal("application data created")
	}
	if _, err := os.Stat(outputPath); !os.IsNotExist(err) {
		t.Fatal("failed inference created output")
	}
	if err := os.WriteFile(outputPath, []byte("SYNTHETIC PRESERVE"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := run([]string{"local-research", configPath, requestPath, outputPath}); err == nil || !strings.Contains(err.Error(), "new file") {
		t.Fatal("existing output not refused")
	}
	data, err := os.ReadFile(outputPath)
	if err != nil || string(data) != "SYNTHETIC PRESERVE" {
		t.Fatal("existing output changed")
	}
}
