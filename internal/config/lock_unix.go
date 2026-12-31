// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT

//go:build !windows

package config

import (
	"os"
	"syscall"
)

func lockExclusive(f *os.File) error {
	return syscall.Flock(int(f.Fd()), syscall.LOCK_EX|syscall.LOCK_NB)
}
