//go:build linux

// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

package localai

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestMain(m *testing.M) {
	args := make(map[string]string)
	for i := 1; i+1 < len(os.Args); i++ {
		args[os.Args[i]] = os.Args[i+1]
	}
	if args["--api-key-file"] != "" {
		model, err := os.ReadFile(args["-m"])
		if err != nil || string(model) == "EXIT" {
			os.Exit(7)
		}
		if os.Getenv("HEALTHBANK_MYSQL_DSN") != "" || os.Getenv("HTTP_PROXY") != "" {
			os.Exit(11)
		}
		// The owned model process must never spend the answer budget on thinking.
		if args["--reasoning"] != "off" {
			os.Exit(12)
		}
		key, err := os.ReadFile(args["--api-key-file"])
		if err != nil {
			os.Exit(8)
		}
		listener, err := net.Listen("tcp4", "127.0.0.1:"+args["--port"])
		if err != nil {
			os.Exit(9)
		}
		server := &http.Server{Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Header.Get("Authorization") != "Bearer "+string(key) {
				w.WriteHeader(http.StatusUnauthorized)
				return
			}
			if r.URL.Path != "/props" {
				if strings.HasPrefix(string(model), "INFER") {
					w.Header().Set("Content-Type", "application/json")
					switch r.URL.Path {
					case "/slots":
						_, _ = w.Write([]byte(`[{"n_ctx":2048,"is_processing":false}]`))
					case "/apply-template":
						_, _ = w.Write([]byte(`{"prompt":"SYNTHETIC TEMPLATE"}`))
					case "/tokenize":
						count := 3
						if string(model) == "INFER_FULL" {
							count = 1024
						}
						_ = json.NewEncoder(w).Encode(map[string]any{"tokens": make([]int, count)})
					case "/v1/chat/completions":
						_ = os.WriteFile(args["-m"]+".inferred", []byte("SYNTHETIC"), 0600)
						var request any
						_ = json.NewDecoder(r.Body).Decode(&request)
						answer, _ := json.Marshal(map[string]any{"task_id": at(request, "response_format", "json_schema", "schema", "properties", "task_id", "const"), "claims": []any{}, "unknowns": []string{"SYNTHETIC UNKNOWN"}})
						_ = json.NewEncoder(w).Encode(map[string]any{"model": "healthbank-local", "choices": []any{map[string]any{"index": 0, "finish_reason": "stop", "message": map[string]any{"role": "assistant", "content": string(answer)}}}})
					}
					return
				}
				switch string(model) {
				case "BLOCK":
					if r.URL.Path == "/slots" {
						_ = os.WriteFile(args["-m"]+".entered", []byte("SYNTHETIC"), 0600)
						w.WriteHeader(http.StatusOK)
						w.(http.Flusher).Flush()
						<-r.Context().Done()
						return
					}
				case "REDIRECT":
					w.Header().Set("Location", "http://127.0.0.1:1/private?secret=SYNTHETIC-SECRET")
					w.WriteHeader(http.StatusTemporaryRedirect)
					return
				case "OVERSIZE":
					_, _ = w.Write([]byte(strings.Repeat("x", (1<<20)+1)))
					return
				case "DUPLICATE":
					_, _ = w.Write([]byte(`{"x":1,"x":2}`))
					return
				}
			}
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"synthetic":true}`))
		})}
		_ = server.Serve(listener)
		os.Exit(0)
	}
	os.Exit(m.Run())
}

func fileDigest(t *testing.T, name string) string {
	t.Helper()
	data, err := os.ReadFile(name)
	if err != nil {
		t.Fatal(err)
	}
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}

func testConfig(t *testing.T) Config {
	t.Helper()
	binary, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	model := filepath.Join(t.TempDir(), "synthetic.gguf")
	if err := os.WriteFile(model, []byte("SYNTHETIC MODEL ONLY"), 0600); err != nil {
		t.Fatal(err)
	}
	return Config{Binary: binary, Model: model, BinarySHA256: fileDigest(t, binary), ModelSHA256: fileDigest(t, model), ContextTokens: 2048, Threads: 2}
}

func TestOwnedProcessLifetime(t *testing.T) {
	t.Setenv("HEALTHBANK_MYSQL_DSN", "synthetic-private-setting")
	cfg := testConfig(t)
	temporary := t.TempDir()
	t.Setenv("TMPDIR", temporary)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	runtime, err := Start(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = runtime.Close() })
	if !runtime.Alive() || len(runtime.ID()) != 64 {
		t.Fatal("runtime not alive or missing independent ID")
	}
	files, err := os.ReadDir(temporary)
	if err != nil || len(files) != 1 {
		t.Fatal("expected one owned authentication directory")
	}
	key, err := os.ReadFile(filepath.Join(temporary, files[0].Name(), "api.key"))
	if err != nil || len(key) != 64 || strings.Contains(runtime.ID(), string(key[:16])) {
		t.Fatal("runtime ID must not disclose bearer material")
	}
	cancel()
	if err := runtime.Close(); err != nil || runtime.Alive() {
		t.Fatalf("cleanup failed: %v", err)
	}
	if err := runtime.Close(); err != nil {
		t.Fatal(err)
	}
	files, err = os.ReadDir(temporary)
	if err != nil || len(files) != 0 {
		t.Fatal("authentication material remained after process exit")
	}
}

func TestFailedProcessCleanupAndArtifactRejection(t *testing.T) {
	cfg := testConfig(t)
	if err := os.WriteFile(cfg.Model, []byte("EXIT"), 0600); err != nil {
		t.Fatal(err)
	}
	cfg.ModelSHA256 = fileDigest(t, cfg.Model)
	temporary := t.TempDir()
	t.Setenv("TMPDIR", temporary)
	if _, err := Start(context.Background(), cfg); err == nil {
		t.Fatal("exited backend accepted")
	}
	files, err := os.ReadDir(temporary)
	if err != nil || len(files) != 0 {
		t.Fatal("failed startup retained authentication material")
	}
	cfg.ModelSHA256 = strings.Repeat("0", 64)
	if _, err := Start(context.Background(), cfg); err == nil || !strings.Contains(err.Error(), "digest mismatch") {
		t.Fatalf("wrong artifact accepted: %v", err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := Start(ctx, cfg); err == nil {
		t.Fatal("cancelled startup accepted")
	}
}
