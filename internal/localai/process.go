// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

// Package localai owns explicitly configured device-local model processes.
package localai

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

// Config pins local artifacts; no download, arbitrary flags or remote model URL
// is accepted. Hashes establish selected bytes, not independent publisher trust.
type Config struct {
	Binary        string `json:"binary"`
	Model         string `json:"model"`
	BinarySHA256  string `json:"binary_sha256"`
	ModelSHA256   string `json:"model_sha256"`
	ContextTokens int    `json:"context_tokens"`
	Threads       int    `json:"threads"`
}

// Runtime owns its process and ephemeral authentication file. It must not be
// shared across users or restarted behind an existing runtime ID.
type Runtime struct {
	id                   string
	cancel               context.CancelFunc
	done                 chan struct{}
	cleanup              error // published by closing done
	exit                 error // published by closing done
	address, token, port string
	pid                  int
	lifetime             context.Context
	rpcClient            *http.Client
	gate                 chan struct{}
}

func verifiedFile(ctx context.Context, name, expected string, maximum int64) (string, error) {
	if !filepath.IsAbs(name) {
		return "", errors.New("local model artifacts require absolute paths")
	}
	want, err := hex.DecodeString(expected)
	if err != nil || len(want) != sha256.Size {
		return "", errors.New("local model artifacts require SHA-256 digests")
	}
	resolved, err := filepath.EvalSymlinks(name)
	if err != nil {
		return "", errors.New("local model artifact cannot be resolved")
	}
	f, err := os.Open(resolved)
	if err != nil {
		return "", errors.New("local model artifact cannot be opened")
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil || !info.Mode().IsRegular() || info.Size() == 0 || info.Size() > maximum {
		return "", errors.New("local model artifact type or size is invalid")
	}
	h := sha256.New()
	buffer := make([]byte, 64<<10)
	var total int64
	for {
		if err := ctx.Err(); err != nil {
			return "", err
		}
		n, readErr := f.Read(buffer)
		total += int64(n)
		if total > maximum {
			return "", errors.New("local model artifact exceeded its size limit")
		}
		_, _ = h.Write(buffer[:n])
		if errors.Is(readErr, io.EOF) {
			break
		}
		if readErr != nil {
			return "", errors.New("local model artifact could not be read completely")
		}
	}
	if !strings.EqualFold(hex.EncodeToString(h.Sum(nil)), expected) {
		return "", errors.New("local model artifact digest mismatch")
	}
	return resolved, nil
}

// StartupDeadline bounds artifact verification, process start and readiness.
// Every research run starts a fresh process and re-hashes the whole model before
// execution. On a 2015 4-core laptop without SHA extensions the 2.7 GB Q4_K_M
// model measured ~12 s to hash with a warm page cache, ~47 s cold (disk-bound),
// plus ~10 s to load, so the first run after boot hit the former 60-second limit.
// 120 s keeps about 2x margin and leaves inference most of ResearchDeadline.
const StartupDeadline = 120 * time.Second

// Start verifies files and starts one CPU slot under StartupDeadline. File reads
// check cancellation between chunks; shutdown may need additional time. Parent
// cancellation ends the process lifetime.
func Start(parent context.Context, cfg Config) (*Runtime, error) {
	if cfg.ContextTokens < 2048 || cfg.ContextTokens > 32768 || cfg.Threads < 1 || cfg.Threads > 8 {
		return nil, errors.New("local model context or CPU thread limit is invalid")
	}
	startup, stopStartup := context.WithTimeout(parent, StartupDeadline)
	defer stopStartup()
	binary, err := verifiedFile(startup, cfg.Binary, cfg.BinarySHA256, 512<<20)
	if err != nil {
		return nil, fmt.Errorf("verify executable: %w", err)
	}
	model, err := verifiedFile(startup, cfg.Model, cfg.ModelSHA256, 8<<30)
	if err != nil {
		return nil, fmt.Errorf("verify model: %w", err)
	}
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		return nil, errors.New("allocate local model port failed")
	}
	address := listener.Addr().String()
	_, port, _ := net.SplitHostPort(address)
	if err := listener.Close(); err != nil {
		return nil, err
	}
	// Verify socket ownership before sending the bearer key; reserving and
	// releasing a port alone cannot establish who subsequently bound it.
	key := make([]byte, 64)
	if _, err := rand.Read(key); err != nil {
		return nil, err
	}
	token, runtimeID := hex.EncodeToString(key[:32]), hex.EncodeToString(key[32:])
	clear(key)
	dir, err := os.MkdirTemp("", "healthbank-local-model-")
	if err != nil {
		return nil, errors.New("create local model authentication directory failed")
	}
	keyFile := filepath.Join(dir, "api.key")
	if err := os.WriteFile(keyFile, []byte(token), 0600); err != nil {
		return nil, errors.Join(errors.New("create local model authentication file failed"), os.RemoveAll(dir))
	}
	lifetime, cancel := context.WithCancel(parent)
	// Reasoning stays off: the research contract is one schema-constrained answer
	// within max_tokens 1024 and the shared ResearchDeadline, and thinking tokens
	// are neither validated nor shown. A CPU-only Qwen3.5-4B spent whole budgets on
	// reasoning_content and never produced the answer. For models without a
	// thinking template the flag changes nothing.
	cmd := exec.CommandContext(lifetime, binary, "-m", model, "--alias", "healthbank-local", "--host", "127.0.0.1", "--port", port,
		"-c", strconv.Itoa(cfg.ContextTokens), "-np", "1", "-t", strconv.Itoa(cfg.Threads), "-ngl", "0", "--jinja", "--reasoning", "off",
		"--no-context-shift", "--log-disable", "--api-key-file", keyFile)
	cmd.Dir = filepath.Dir(binary)
	cmd.Stdout, cmd.Stderr = io.Discard, io.Discard
	for _, entry := range os.Environ() {
		name, _, _ := strings.Cut(entry, "=")
		upper := strings.ToUpper(name)
		if upper == "PATH" || upper == "LANG" || strings.HasPrefix(upper, "LC_") ||
			upper == "TMPDIR" || upper == "TMP" || upper == "TEMP" {
			cmd.Env = append(cmd.Env, entry)
		}
	}
	cmd.Env = append(cmd.Env, "HF_HUB_OFFLINE=1")
	if err := configureProcess(cmd); err != nil {
		cancel()
		return nil, errors.Join(err, os.RemoveAll(dir))
	}
	if err := cmd.Start(); err != nil {
		cancel()
		return nil, errors.Join(errors.New("start local model executable failed"), os.RemoveAll(dir))
	}
	transport := &http.Transport{Proxy: nil, DialContext: (&net.Dialer{Timeout: 3 * time.Second}).DialContext, MaxConnsPerHost: 1, MaxIdleConnsPerHost: 1, ResponseHeaderTimeout: 3 * time.Second}
	r := &Runtime{id: runtimeID, cancel: cancel, done: make(chan struct{}), address: address, token: token, port: port,
		pid: cmd.Process.Pid, lifetime: lifetime, gate: make(chan struct{}, 1),
		rpcClient: &http.Client{Transport: &http.Transport{Proxy: nil, DisableKeepAlives: true, MaxConnsPerHost: 1,
			DialContext: (&net.Dialer{Timeout: 3 * time.Second}).DialContext, ResponseHeaderTimeout: ResearchDeadline},
			CheckRedirect: func(_ *http.Request, _ []*http.Request) error { return errors.New("local model redirect rejected") }}}
	go func() {
		r.exit = cmd.Wait()
		cancel()
		transport.CloseIdleConnections()
		r.cleanup = os.RemoveAll(dir)
		close(r.done)
	}()
	client := &http.Client{Transport: transport, Timeout: 3 * time.Second, CheckRedirect: func(_ *http.Request, _ []*http.Request) error { return errors.New("local model redirect rejected") }}
	ticker := time.NewTicker(100 * time.Millisecond)
	defer ticker.Stop()
	for {
		if err := startup.Err(); err != nil {
			return nil, errors.Join(err, r.Close())
		}
		select {
		case <-r.done:
			return nil, errors.Join(errors.New("local model exited before readiness"), r.exit, r.cleanup)
		default:
		}
		if !ownsListener(cmd.Process.Pid, port) {
			select {
			case <-startup.Done():
			case <-r.done:
			case <-ticker.C:
			}
			continue
		}
		req, _ := http.NewRequestWithContext(startup, http.MethodGet, "http://"+address+"/props", nil)
		req.Header.Set("Authorization", "Bearer "+token)
		response, requestErr := client.Do(req)
		if requestErr == nil {
			status := response.StatusCode
			count, readErr := io.Copy(io.Discard, io.LimitReader(response.Body, (1<<20)+1))
			_ = response.Body.Close()
			if status == http.StatusOK && readErr == nil && count <= 1<<20 && ownsListener(cmd.Process.Pid, port) && r.Alive() {
				return r, nil
			}
		}
		select {
		case <-startup.Done():
		case <-r.done:
		case <-ticker.C:
		}
	}
}

// ID identifies this lifetime without disclosing the bearer key or file paths.
func (r *Runtime) ID() string { return r.id }

// Alive reports only process lifetime, not inference readiness or model quality.
func (r *Runtime) Alive() bool {
	select {
	case <-r.done:
		return false
	default:
		return true
	}
}

// Close is idempotent, waits for process exit and removes only its own temporary
// authentication directory. Deliberate termination is not reported as failure.
func (r *Runtime) Close() error {
	r.cancel()
	<-r.done
	return r.cleanup
}
