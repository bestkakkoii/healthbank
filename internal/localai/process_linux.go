// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.

package localai

import (
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"time"
)

func ownsListener(pid int, port string) bool {
	value, err := strconv.ParseUint(port, 10, 16)
	if err != nil {
		return false
	}
	base := filepath.Join("/proc", strconv.Itoa(pid))
	directory, err := os.Open(filepath.Join(base, "fd"))
	if err != nil {
		return false
	}
	fds, err := directory.ReadDir(4097)
	_ = directory.Close()
	if (err != nil && !errors.Is(err, io.EOF)) || len(fds) > 4096 {
		return false
	}
	sockets := make(map[string]bool)
	for _, fd := range fds {
		link, err := os.Readlink(filepath.Join(base, "fd", fd.Name()))
		if err == nil && strings.HasPrefix(link, "socket:[") && strings.HasSuffix(link, "]") {
			sockets[strings.TrimSuffix(strings.TrimPrefix(link, "socket:["), "]")] = true
		}
	}
	f, err := os.Open(filepath.Join(base, "net", "tcp"))
	if err != nil {
		return false
	}
	defer f.Close()
	data, err := io.ReadAll(io.LimitReader(f, (1<<20)+1))
	if err != nil || len(data) > 1<<20 {
		return false
	}
	want := fmt.Sprintf("0100007F:%04X", value)
	for _, line := range strings.Split(string(data), "\n") {
		fields := strings.Fields(line)
		if len(fields) > 9 && fields[1] == want && fields[3] == "0A" && sockets[fields[9]] {
			return true
		}
	}
	return false
}

func configureProcess(cmd *exec.Cmd) error {
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	cmd.Cancel = func() error {
		err := syscall.Kill(-cmd.Process.Pid, syscall.SIGTERM)
		if errors.Is(err, syscall.ESRCH) {
			return os.ErrProcessDone
		}
		return err
	}
	cmd.WaitDelay = 5 * time.Second
	return nil
}
