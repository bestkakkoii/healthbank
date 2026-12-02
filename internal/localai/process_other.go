//go:build !linux

// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

package localai

import (
	"errors"
	"os/exec"
)

func configureProcess(_ *exec.Cmd) error {
	return errors.New("owned local model processes currently require Linux")
}

func ownsListener(_ int, _ string) bool { return false }
