// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"

	"github.com/bestkakkoii/healthbank/internal/localai"
	"github.com/bestkakkoii/healthbank/internal/strictjson"
)

func readResearchFile(name string, limit int64) ([]byte, error) {
	f, err := os.Open(name)
	if err != nil {
		return nil, errors.New("local research input cannot be opened")
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil || !info.Mode().IsRegular() || info.Size() == 0 || info.Size() > limit {
		return nil, errors.New("local research input type or size is invalid")
	}
	data, err := io.ReadAll(io.LimitReader(f, limit+1))
	if err != nil || int64(len(data)) > limit {
		clear(data)
		return nil, errors.New("local research input could not be read within its limit")
	}
	return data, nil
}

func readResearchConfig(name string) (localai.Config, error) {
	var cfg localai.Config
	data, err := readResearchFile(name, 16<<10)
	if err != nil {
		return cfg, err
	}
	defer clear(data)
	if strictjson.Validate(data, strictjson.Options{MaxDepth: 4, FoldNames: true}) != nil {
		return cfg, errors.New("local research configuration JSON is invalid")
	}
	var fields map[string]json.RawMessage
	if json.Unmarshal(data, &fields) != nil || len(fields) != 6 {
		return cfg, errors.New("local research configuration fields are invalid")
	}
	for _, key := range []string{"binary", "model", "binary_sha256", "model_sha256", "context_tokens", "threads"} {
		if value, ok := fields[key]; !ok || bytes.Equal(bytes.TrimSpace(value), []byte("null")) {
			return cfg, errors.New("local research configuration fields are invalid")
		}
	}
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.DisallowUnknownFields()
	if decoder.Decode(&cfg) != nil {
		return cfg, errors.New("local research configuration fields are invalid")
	}
	return cfg, nil
}

// localResearch never loads application settings, SQL, identity keys or official
// credentials. It writes only an explicitly named new user-managed result file.
func localResearch(ctx context.Context, configPath, requestPath, outputPath string) error {
	if _, err := os.Lstat(outputPath); !errors.Is(err, os.ErrNotExist) {
		return errors.New("local research output must be a new file")
	}
	cfg, err := readResearchConfig(configPath)
	if err != nil {
		return err
	}
	request, err := readResearchFile(requestPath, 256<<10)
	if err != nil {
		return err
	}
	defer clear(request)
	controller := localai.NewController(cfg)
	defer func() { _ = controller.Close(context.Background()) }()
	owner := make([]byte, 32)
	if _, err := rand.Read(owner); err != nil {
		return errors.New("local research owner generation failed")
	}
	result, err := controller.Run(ctx, hex.EncodeToString(owner), request)
	clear(owner)
	if err != nil {
		return err
	}
	defer clear(result.Response)
	if err := ctx.Err(); err != nil {
		return err
	}
	data, err := json.MarshalIndent(result, "", "  ")
	if err != nil {
		return errors.New("local research output encoding failed")
	}
	defer clear(data)
	f, err := os.OpenFile(outputPath, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		return errors.New("local research output could not be created exclusively")
	}
	written, writeErr := f.Write(data)
	syncErr := f.Sync()
	closeErr := f.Close()
	if written != len(data) || writeErr != nil || syncErr != nil || closeErr != nil {
		return errors.New("local research output write failed; a partial new file may remain")
	}
	fmt.Println("本機研究已完成，模型程序已關閉。結果仍待查核；請配合原始研究快照核對引用與主張。輸出檔未加密，請自行妥善保管。")
	return nil
}
