#!/usr/bin/env python3
"""Single-owner, bounded writer for already authorized private response bytes.

Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.
No HTTP client: callers must exclude credentials before supplying any stream.
"""

from __future__ import annotations

import hashlib
import copy
import json
import os
from pathlib import Path
import threading
from typing import BinaryIO, Callable
import uuid

import verify_response_evidence as evidence


class CaptureWriter:
    """One new private directory per batch; failed batches remain unpublished.

    Calls are serialized by a lock. No background task or stream ownership is
    transferred: callers close their streams and provide bounded read timeouts.
    Cancellation callbacks must be quick and must not re-enter this writer.
    Cancellation is checked between reads and before publication. Failure is
    terminal; partial files remain available for private diagnosis, never reused.
    """

    def __init__(self, directory: Path):
        directory = directory.resolve()
        repository = Path(__file__).resolve().parents[1]
        if directory == repository or repository in directory.parents:
            raise evidence.EvidenceError("private_directory_required")
        directory.mkdir(mode=0o700, parents=False, exist_ok=False)
        self.directory = directory
        self.receipts: list[dict] = []
        self.total = 0
        self.state = "open"
        self.lock = threading.Lock()

    def require_open(self):
        if self.state != "open":
            raise evidence.EvidenceError("capture_not_open")

    @staticmethod
    def check_cancel(cancelled: Callable[[], bool]):
        if cancelled():
            raise evidence.EvidenceError("capture_cancelled")

    def append(self, stream: BinaryIO, *, parent_id: str | None = None,
               source: dict | None = None,
               cancelled: Callable[[], bool] = lambda: False) -> str:
        with self.lock:
            self.require_open()
            try:
                self.check_cancel(cancelled)
                source = copy.deepcopy(source)
                evidence.validate_source(source)
                if source is not None and any(r["source"] is not None and
                        evidence.source_identity(r["source"]) != evidence.source_identity(source)
                        for r in self.receipts):
                    raise evidence.EvidenceError("source_batch_mismatch")
                if parent_id is not None and parent_id not in {r["id"] for r in self.receipts}:
                    raise evidence.EvidenceError("receipt_parent")
                if len(self.receipts) >= evidence.MAX_RECEIPTS:
                    raise evidence.EvidenceError("receipt_limit")
                rid = uuid.uuid4().hex
                digest = hashlib.sha256()
                size = 0
                # Exclusive creation; previous files can never be overwritten.
                with (self.directory / (rid + ".body")).open("xb") as destination:
                    while True:
                        self.check_cancel(cancelled)
                        remaining = min(evidence.MAX_RESPONSE_BYTES - size,
                                        evidence.MAX_TOTAL_BYTES - self.total - size)
                        block = stream.read(min(65536, remaining + 1))
                        if not isinstance(block, bytes):
                            raise evidence.EvidenceError("invalid_stream")
                        if len(block) > min(65536, remaining + 1):
                            raise evidence.EvidenceError("invalid_stream")
                        if not block:
                            break
                        if len(block) > remaining:
                            raise evidence.EvidenceError("capture_byte_limit")
                        destination.write(block)
                        digest.update(block)
                        size += len(block)
                    self.check_cancel(cancelled)
                    destination.flush()
                    os.fsync(destination.fileno())
                self.receipts.append({"id": rid, "parent_id": parent_id,
                                      "bytes": size, "sha256": digest.hexdigest(), "source": source})
                self.total += size
                return rid
            except BaseException:
                self.state = "failed"
                raise

    def publish(self, *, cancelled: Callable[[], bool] = lambda: False) -> dict:
        with self.lock:
            self.require_open()
            try:
                self.check_cancel(cancelled)
                raw = json.dumps({"schema": "healthbank.response-evidence.v2",
                                  "receipts": self.receipts}, separators=(",", ":")).encode("utf-8")
                result = evidence.verify_manifest(self.directory, raw)
                pending = self.directory / "manifest.pending"
                with pending.open("xb") as stream:
                    stream.write(raw)
                    stream.flush()
                    os.fsync(stream.fileno())
                self.check_cancel(cancelled)
                # Hard-link publication is atomic and refuses an existing target
                # on Windows and Linux. No replacement or fallback overwrite.
                os.link(pending, self.directory / "manifest.json")
                self.state = "published"
                return result
            except BaseException:
                self.state = "failed"
                raise

    def cancel(self):
        with self.lock:
            self.require_open()
            self.state = "cancelled"
