// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

package localai

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"unicode/utf16"

	"github.com/bestkakkoii/healthbank/internal/strictjson"
)

// InferenceResult preserves the model packet, not reconstructed source values.
// Schema/citation checks do not establish the truth of model claims. Consumers
// must resolve originals from their own fixed snapshot before presenting them.
type InferenceResult struct {
	Schema        string          `json:"schema"`
	Status        string          `json:"status"`
	Model         string          `json:"model"`
	BinarySHA256  string          `json:"binary_sha256"`
	ModelSHA256   string          `json:"model_sha256"`
	Threads       int             `json:"threads"`
	RuntimeID     string          `json:"runtime_id"`
	RequestSHA256 string          `json:"request_sha256"`
	PromptTokens  int             `json:"prompt_tokens"`
	ContextTokens int             `json:"context_tokens"`
	OutputTokens  int             `json:"output_tokens"`
	Response      json.RawMessage `json:"response"`
}

// ErrContextInsufficient reports that the exact templated prompt plus the fixed
// answer reservation does not fit the runtime's context. Nothing was inferred
// and nothing was truncated; a caller may retry with less selected evidence.
var ErrContextInsufficient = errors.New("local model context is insufficient; input was not truncated")

// RunResearch is the single device-local entry point for CLI/API callers. Every
// call owns a fresh process; no model KV state is reused between requests/users.
// The caller supplies admission control. Startup and inference together share
// ResearchDeadline; process shutdown may require additional time.
func RunResearch(ctx context.Context, cfg Config, request []byte) (result *InferenceResult, err error) {
	if len(request) > requestLimit {
		return nil, errors.New("local model request exceeds its size limit")
	}
	request = bytes.Clone(request)
	defer clear(request)
	if err := requestAllowed("/v1/chat/completions", request); err != nil {
		return nil, err
	}
	ctx, cancel := context.WithTimeout(ctx, ResearchDeadline)
	defer cancel()
	runtime, err := Start(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("local model startup: %w", err)
	}
	defer func() {
		err = errors.Join(err, runtime.Close(), ctx.Err())
		if err != nil && result != nil {
			clear(result.Response)
			result = nil
		}
	}()
	result, err = runtime.infer(ctx, request)
	if err != nil {
		return nil, err
	}
	// Start verified these exact configured artifact digests before execution.
	// Retain reproducibility identifiers without exposing device-local paths.
	result.Schema = "healthbank.local-research.v1"
	result.BinarySHA256 = strings.ToLower(cfg.BinarySHA256)
	result.ModelSHA256 = strings.ToLower(cfg.ModelSHA256)
	result.Threads = cfg.Threads
	if err := ctx.Err(); err != nil {
		clear(result.Response)
		return nil, err
	}
	return result, nil
}

func (r *Runtime) infer(ctx context.Context, request []byte) (*InferenceResult, error) {
	lease, err := r.BeginResearch(ctx, r.ID())
	if err != nil {
		return nil, err
	}
	defer lease.Close()
	capacity := func() (int, error) {
		data, err := lease.Call(ctx, "/slots", nil)
		if err != nil {
			return 0, err
		}
		var slots []struct {
			Context    int   `json:"n_ctx"`
			Processing *bool `json:"is_processing"`
		}
		if json.Unmarshal(data, &slots) != nil || len(slots) != 1 || slots[0].Processing == nil || *slots[0].Processing || slots[0].Context < 2048 || slots[0].Context > 32768 {
			return 0, errors.New("local model slot is busy or capacity is unknown")
		}
		return slots[0].Context, nil
	}
	contextTokens, err := capacity()
	if err != nil {
		return nil, fmt.Errorf("local model capacity: %w", err)
	}
	data, err := lease.Call(ctx, "/apply-template", request)
	if err != nil {
		return nil, fmt.Errorf("local model template: %w", err)
	}
	var formatted struct {
		Prompt string `json:"prompt"`
	}
	if json.Unmarshal(data, &formatted) != nil || len(formatted.Prompt) == 0 || len(formatted.Prompt) > requestLimit {
		return nil, errors.New("local model template is invalid or oversized")
	}
	tokenRequest, err := json.Marshal(map[string]any{"content": formatted.Prompt, "add_special": true, "parse_special": true})
	if err != nil {
		return nil, err
	}
	data, err = lease.Call(ctx, "/tokenize", tokenRequest)
	if err != nil {
		return nil, fmt.Errorf("local model tokenizer: %w", err)
	}
	var tokenized struct {
		Tokens []int64 `json:"tokens"`
	}
	if json.Unmarshal(data, &tokenized) != nil || len(tokenized.Tokens) == 0 || len(tokenized.Tokens) > 131072 {
		return nil, errors.New("local model tokenizer returned invalid tokens")
	}
	for _, token := range tokenized.Tokens {
		if token < 0 || token > 9007199254740991 {
			return nil, errors.New("local model tokenizer returned invalid tokens")
		}
	}
	if len(tokenized.Tokens)+1024 >= contextTokens {
		return nil, ErrContextInsufficient
	}
	current, err := capacity()
	if err != nil {
		return nil, fmt.Errorf("local model capacity recheck: %w", err)
	}
	if current != contextTokens {
		return nil, errors.New("local model capacity changed before inference")
	}
	response, err := lease.Call(ctx, "/v1/chat/completions", request)
	if err != nil {
		return nil, fmt.Errorf("local model inference: %w", err)
	}
	if err := checkResearchResponse(request, response); err != nil {
		clear(response)
		return nil, err
	}
	digest := sha256.Sum256(request)
	return &InferenceResult{Status: "unverified", Model: "healthbank-local", RuntimeID: r.ID(), RequestSHA256: hex.EncodeToString(digest[:]),
		PromptTokens: len(tokenized.Tokens), ContextTokens: contextTokens, OutputTokens: 1024, Response: response}, nil
}

// This mirrors the frontend answer boundary, but deliberately does not claim
// that supplied citation IDs exist in an original dataset held by the caller.
func checkResearchResponse(request, response []byte) error {
	if len(response) > 128<<10 || strictjson.Validate(response, strictjson.Options{MaxDepth: 24, FoldNames: true}) != nil {
		return errors.New("local model answer rejected: response_json")
	}
	var envelope map[string]json.RawMessage
	if json.Unmarshal(response, &envelope) != nil {
		return errors.New("local model answer rejected: response_envelope")
	}
	var model string
	var choices []struct {
		Index   *int                       `json:"index"`
		Finish  string                     `json:"finish_reason"`
		Message map[string]json.RawMessage `json:"message"`
	}
	if json.Unmarshal(envelope["model"], &model) != nil || model != "healthbank-local" || json.Unmarshal(envelope["choices"], &choices) != nil || len(choices) != 1 {
		return errors.New("local model answer rejected: model_or_choices")
	}
	choice := choices[0]
	if choice.Index == nil || *choice.Index != 0 || choice.Finish != "stop" {
		return errors.New("local model answer rejected: completion")
	}
	var role, content string
	if json.Unmarshal(choice.Message["role"], &role) != nil || role != "assistant" || json.Unmarshal(choice.Message["content"], &content) != nil || len(content) == 0 || len(content) > 32<<10 {
		return errors.New("local model answer rejected: message")
	}
	for _, key := range []string{"tool_calls", "function_call"} {
		if _, exists := choice.Message[key]; exists {
			return errors.New("local model answer rejected: tool_call")
		}
	}
	if refusal, exists := choice.Message["refusal"]; exists && string(refusal) != "null" {
		return errors.New("local model answer rejected: refusal")
	}
	if strictjson.Validate([]byte(content), strictjson.Options{MaxDepth: 24, FoldNames: true}) != nil {
		return errors.New("local model answer rejected: answer_json")
	}
	answer, err := object([]byte(content), "task_id", "claims", "unknowns")
	if err != nil {
		return errors.New("local model answer rejected: answer_fields")
	}
	var source any
	if json.Unmarshal(request, &source) != nil {
		return errors.New("local model answer rejected: request_json")
	}
	format := at(source, "response_format", "json_schema", "schema", "properties")
	var taskID string
	if json.Unmarshal(answer["task_id"], &taskID) != nil || taskID != at(format, "task_id", "const") {
		return errors.New("local model answer rejected: task")
	}
	refs, ok := at(format, "claims", "items", "properties", "citations", "items", "enum").([]any)
	if !ok {
		return errors.New("local model answer rejected: request_references")
	}
	selected := make(map[string]bool, len(refs))
	for _, ref := range refs {
		if value, ok := ref.(string); ok {
			selected[value] = true
		}
	}
	var claims []json.RawMessage
	var unknowns []string
	if json.Unmarshal(answer["claims"], &claims) != nil || claims == nil || len(claims) > 20 || json.Unmarshal(answer["unknowns"], &unknowns) != nil || unknowns == nil || len(unknowns) > 20 || len(claims)+len(unknowns) == 0 {
		return errors.New("local model answer rejected: answer_collections")
	}
	nonempty := func(value string, max int) bool {
		return strings.TrimSpace(value) != "" && len(utf16.Encode([]rune(value))) <= max
	}
	for _, raw := range claims {
		claim, err := object(raw, "text", "citations")
		if err != nil {
			return errors.New("local model answer rejected: claim_fields")
		}
		var text string
		var citations []string
		if json.Unmarshal(claim["text"], &text) != nil || !nonempty(text, 4096) || json.Unmarshal(claim["citations"], &citations) != nil || len(citations) == 0 || len(citations) > 20 {
			return errors.New("local model answer rejected: claim_content")
		}
		seen := map[string]bool{}
		for _, ref := range citations {
			if !selected[ref] {
				return errors.New("local model answer rejected: citation_unselected")
			}
			if seen[ref] {
				return errors.New("local model answer rejected: citation_duplicate")
			}
			seen[ref] = true
		}
	}
	for _, text := range unknowns {
		if !nonempty(text, 2048) {
			return errors.New("local model answer rejected: unknown_content")
		}
	}
	return nil
}
