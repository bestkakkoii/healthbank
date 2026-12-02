// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

package localai

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strconv"
	"strings"

	"github.com/bestkakkoii/healthbank/internal/strictjson"
)

const requestLimit = 256 << 10

var taskIDPattern = regexp.MustCompile(`^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$`)
var citationPattern = regexp.MustCompile(`^sha256:[a-f0-9]{64}#/`)

const answerFormat = `{"type":"json_schema","json_schema":{"name":"healthbank_research_answer","strict":true,"schema":{"type":"object","additionalProperties":false,"required":["task_id","claims","unknowns"],"properties":{"task_id":{"type":"string","const":""},"claims":{"type":"array","maxItems":20,"items":{"type":"object","additionalProperties":false,"required":["text","citations"],"properties":{"text":{"type":"string","minLength":1,"maxLength":4096},"citations":{"type":"array","minItems":1,"maxItems":20,"uniqueItems":true,"items":{"type":"string","enum":[]}}}}},"unknowns":{"type":"array","maxItems":20,"items":{"type":"string","minLength":1,"maxLength":2048}}}}}}`

func at(value any, keys ...string) any {
	for _, key := range keys {
		object, ok := value.(map[string]any)
		if !ok {
			return nil
		}
		value = object[key]
	}
	return value
}

// validCitationEnum accepts the two citation vocabularies a request may carry:
// current writers cite per-task evidence labels E1…En (exactly that sequence, so
// the label format stays canonical and cheap to generate), and requests
// downloaded before the labels cite full `sha256:<hex>#/…` references. A single
// enum never mixes the two.
func validCitationEnum(refs []any) bool {
	if len(refs) < 1 || len(refs) > 20 {
		return false
	}
	first, ok := refs[0].(string)
	if !ok {
		return false
	}
	legacy := citationPattern.MatchString(first)
	seen := make(map[string]bool, len(refs))
	for index, item := range refs {
		ref, ok := item.(string)
		if !ok || len(ref) > 512 || seen[ref] {
			return false
		}
		if legacy && !citationPattern.MatchString(ref) || !legacy && ref != "E"+strconv.Itoa(index+1) {
			return false
		}
		seen[ref] = true
	}
	return true
}

func validateAnswerFormat(data []byte) error {
	invalid := errors.New("local model answer schema is not supported")
	var value, expected any
	if json.Unmarshal(data, &value) != nil {
		return invalid
	}
	taskID, ok := at(value, "json_schema", "schema", "properties", "task_id", "const").(string)
	if !ok || !taskIDPattern.MatchString(taskID) {
		return invalid
	}
	refs, ok := at(value, "json_schema", "schema", "properties", "claims", "items", "properties", "citations", "items", "enum").([]any)
	if !ok || !validCitationEnum(refs) {
		return invalid
	}
	if err := json.Unmarshal([]byte(answerFormat), &expected); err != nil {
		return err
	}
	// Current writers cap each claim by the selected source count. Retain the
	// original fixed-20 wire format for previously downloaded requests; both
	// formats still require unique, selected citations in the actual answer.
	maximum, ok := at(value, "json_schema", "schema", "properties", "claims", "items", "properties", "citations", "maxItems").(float64)
	if !ok || (maximum != float64(len(refs)) && maximum != 20) {
		return invalid
	}
	at(expected, "json_schema", "schema", "properties", "claims", "items", "properties", "citations").(map[string]any)["maxItems"] = maximum
	at(expected, "json_schema", "schema", "properties", "task_id").(map[string]any)["const"] = taskID
	at(expected, "json_schema", "schema", "properties", "claims", "items", "properties", "citations", "items").(map[string]any)["enum"] = refs
	want, err := json.Marshal(expected)
	if err != nil {
		return err
	}
	got, err := json.Marshal(value)
	if err != nil || !bytes.Equal(want, got) {
		return invalid
	}
	return nil
}

func object(data []byte, keys ...string) (map[string]json.RawMessage, error) {
	var value map[string]json.RawMessage
	if err := json.Unmarshal(data, &value); err != nil || len(value) != len(keys) {
		return nil, errors.New("local model request fields are invalid")
	}
	for _, key := range keys {
		if _, ok := value[key]; !ok {
			return nil, errors.New("local model request fields are invalid")
		}
	}
	return value, nil
}

func requestAllowed(path string, data []byte) error {
	if path == "/slots" && len(data) == 0 {
		return nil
	}
	if path != "/tokenize" && path != "/apply-template" && path != "/v1/chat/completions" {
		return errors.New("local model operation is not allowed")
	}
	if len(data) == 0 || len(data) > requestLimit {
		return errors.New("local model request exceeds its size limit")
	}
	if err := strictjson.Validate(data, strictjson.Options{MaxDepth: 24, FoldNames: true}); err != nil {
		return errors.New("local model request JSON is invalid")
	}
	if path == "/tokenize" {
		value, err := object(data, "content", "add_special", "parse_special")
		if err != nil {
			return err
		}
		var content string
		if json.Unmarshal(value["content"], &content) != nil || content == "" || string(value["add_special"]) != "true" || string(value["parse_special"]) != "true" {
			return errors.New("local model tokenizer request is invalid")
		}
		return nil
	}
	value, err := object(data, "model", "stream", "temperature", "max_tokens", "messages", "response_format")
	if err != nil {
		return err
	}
	var model string
	if json.Unmarshal(value["model"], &model) != nil || model != "healthbank-local" ||
		string(value["stream"]) != "false" || string(value["temperature"]) != "0" || string(value["max_tokens"]) != "1024" {
		return errors.New("local model request parameters are invalid")
	}
	var messages []json.RawMessage
	if json.Unmarshal(value["messages"], &messages) != nil || len(messages) != 2 {
		return errors.New("local model messages are invalid")
	}
	for index, message := range messages {
		fields, err := object(message, "role", "content")
		if err != nil {
			return err
		}
		var role, content string
		if json.Unmarshal(fields["role"], &role) != nil || json.Unmarshal(fields["content"], &content) != nil ||
			(role != "system" && index == 0) || (role != "user" && index == 1) || strings.TrimSpace(content) == "" {
			return errors.New("local model accepts only system and user text")
		}
	}
	return validateAnswerFormat(value["response_format"])
}

// Call permits only bounded research operations against this exact process.
// It has no URL parameter, proxy, redirect, automatic retry or streaming output.
func (r *Runtime) Call(ctx context.Context, runtimeID, path string, data []byte) ([]byte, error) {
	lease, err := r.BeginResearch(ctx, runtimeID)
	if err != nil {
		return nil, err
	}
	defer lease.Close()
	return lease.Call(ctx, path, data)
}

// call is reachable only while a research lease holds the runtime gate.
func (r *Runtime) call(ctx context.Context, path string, data []byte) ([]byte, error) {
	if len(data) > requestLimit {
		return nil, errors.New("local model request exceeds its size limit")
	}
	// Own immutable bytes through the HTTP transport lifetime. Do not zero them
	// on cancellation: net/http may still be closing its request-body reader.
	data = bytes.Clone(data)
	if err := requestAllowed(path, data); err != nil {
		return nil, err
	}
	if !r.Alive() || r.lifetime.Err() != nil {
		return nil, errors.New("local model lifetime is no longer valid")
	}
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	callCtx, cancel := context.WithTimeout(ctx, ResearchDeadline)
	defer cancel()
	stop := context.AfterFunc(r.lifetime, cancel)
	defer stop()
	if !ownsListener(r.pid, r.port) {
		return nil, errors.New("local model socket ownership changed")
	}
	method := http.MethodPost
	if path == "/slots" {
		method = http.MethodGet
	}
	req, err := http.NewRequestWithContext(callCtx, method, "http://"+r.address+path, bytes.NewReader(data))
	if err != nil {
		return nil, errors.New("local model request could not be created")
	}
	req.Header.Set("Authorization", "Bearer "+r.token)
	req.Header.Set("Content-Type", "application/json")
	response, err := r.rpcClient.Do(req)
	if err != nil {
		if callCtx.Err() != nil {
			return nil, callCtx.Err()
		}
		return nil, errors.New("local model transport failed; response and redirect details withheld")
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("local model returned HTTP %d", response.StatusCode)
	}
	limit := int64(1 << 20)
	if path == "/v1/chat/completions" {
		limit = 128 << 10
	}
	result, err := io.ReadAll(io.LimitReader(response.Body, limit+1))
	if err != nil || int64(len(result)) > limit {
		clear(result)
		if callCtx.Err() != nil {
			return nil, callCtx.Err()
		}
		return nil, errors.New("local model response was incomplete or oversized")
	}
	if err := callCtx.Err(); err != nil {
		clear(result)
		return nil, err
	}
	if !r.Alive() || r.lifetime.Err() != nil || !ownsListener(r.pid, r.port) {
		clear(result)
		return nil, errors.New("local model lifetime changed during the operation")
	}
	if err := strictjson.Validate(result, strictjson.Options{MaxDepth: 24, FoldNames: true}); err != nil {
		clear(result)
		return nil, errors.New("local model response JSON is invalid")
	}
	return result, nil
}
