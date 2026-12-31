// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT

package config

import (
	"os"
	"syscall"
	"unsafe"
)

var procLockFileEx = syscall.NewLazyDLL("kernel32.dll").NewProc("LockFileEx")

// lockExclusive takes a non-blocking exclusive byte-range lock. It is released
// when the handle closes, matching the advisory flock used on other systems.
// Windows is a development convenience; releases remain Linux executables.
func lockExclusive(f *os.File) error {
	const lockfileFailImmediately, lockfileExclusiveLock = 0x1, 0x2
	var overlapped syscall.Overlapped
	r, _, err := procLockFileEx.Call(f.Fd(), lockfileFailImmediately|lockfileExclusiveLock, 0, 1, 0,
		uintptr(unsafe.Pointer(&overlapped)))
	if r == 0 {
		return err
	}
	return nil
}
