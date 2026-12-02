#!/usr/bin/env python3
"""Verify a private response capture without printing its paths or contents.

Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.
This verifies bytes, not source authenticity, capture authorization or completeness.
"""

from __future__ import annotations

import argparse
from datetime import datetime, date
import hashlib
import json
from pathlib import Path
import re
import stat
from urllib.parse import urlencode

MAX_MANIFEST_BYTES = 4 * 1024 * 1024
MAX_RECEIPTS = 10000
MAX_RESPONSE_BYTES = 16 * 1024 * 1024
MAX_TOTAL_BYTES = 1024 * 1024 * 1024
IDENTIFIER = re.compile(r"[a-zA-Z0-9_-]{1,80}\Z")
DIGEST = re.compile(r"[a-f0-9]{64}\Z")
GENERATION = re.compile(r"[a-f0-9]{32}\Z")


def source_identity(source):
    return (source["generation"], source["origin"], source["execution"])


def request_bytes(request):
    if not isinstance(request, dict) or set(request) != {"path", "query"}:
        raise EvidenceError("request_schema")
    paths = {"/api/ihke3000/ihke3409s01/page_load", "/api/ihke3000/ihke3409s01/search"}
    path, query = request["path"], request["query"]
    if not isinstance(path, str) or path not in paths or not isinstance(query, dict):
        raise EvidenceError("request_schema")
    initial = path.endswith("/page_load")
    if not (initial and not query):
        expected = {"s_type", "s_sort", "s_date", "e_date"}
        if initial:
            expected |= {"nowPage", "pageDataCount"}
        if set(query) != expected or query["s_type"] != "" or query["s_sort"] != "A1":
            raise EvidenceError("request_query")
        if initial:
            if query["s_date"] != "" or query["e_date"] != "" or query["nowPage"] != "1" or query["pageDataCount"] != "50":
                raise EvidenceError("request_query")
        else:
            for key in ("s_date", "e_date"):
                value = query[key]
                if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
                    raise EvidenceError("request_date")
                try:
                    date.fromisoformat(value)
                except ValueError:
                    raise EvidenceError("request_date") from None
            if not "1912-01-01" <= query["s_date"] <= query["e_date"] <= "2200-12-31":
                raise EvidenceError("request_date")
    return ("GET " + path + ("?" + urlencode(sorted(query.items())) if query else "")).encode("ascii")


def validate_source(source):
    """Validate recorded provenance without treating caller assertions as proof."""
    if source is None:
        return
    fields = {"origin", "operation", "method", "execution", "generation",
              "started_at", "received_at", "http_status", "request_sha256"}
    if not isinstance(source, dict) or set(source) not in (fields, fields | {"request"}):
        raise EvidenceError("source_schema")
    if source["origin"] not in ("https://myhealthbank.nhi.gov.tw", "synthetic"):
        raise EvidenceError("source_origin")
    if (source["origin"] == "synthetic") != (source["execution"] == "synthetic"):
        raise EvidenceError("source_origin")
    if (not isinstance(source["operation"], str) or not IDENTIFIER.fullmatch(source["operation"])
            or source["method"] not in ("GET", "POST")
            or source["execution"] not in ("user_device", "server", "synthetic", "unknown")):
        raise EvidenceError("source_operation")
    if (not isinstance(source["generation"], str) or not GENERATION.fullmatch(source["generation"])
            or not isinstance(source["request_sha256"], str) or not DIGEST.fullmatch(source["request_sha256"])):
        raise EvidenceError("source_identity")
    if type(source["http_status"]) is not int or not 100 <= source["http_status"] <= 599:
        raise EvidenceError("source_http_status")
    times = []
    for field in ("started_at", "received_at"):
        value = source[field]
        if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z", value):
            raise EvidenceError("source_time")
        try:
            times.append(datetime.fromisoformat(value.replace("Z", "+00:00")))
        except ValueError:
            raise EvidenceError("source_time") from None
    if times[1] < times[0]:
        raise EvidenceError("source_time_order")
    if "request" in source:
        raw = request_bytes(source["request"])
        operation = "lab_initial" if source["request"]["path"].endswith("/page_load") else "lab_search"
        if source["method"] != "GET" or source["operation"] != operation or hashlib.sha256(raw).hexdigest() != source["request_sha256"]:
            raise EvidenceError("request_digest")


class EvidenceError(ValueError):
    """Only fixed, content-free error codes leave the verifier."""


def object_pairs(pairs):
    value = {}
    for key, item in pairs:
        if key in value:
            raise EvidenceError("duplicate_key")
        value[key] = item
    return value


def bounded_read(path: Path, limit: int) -> bytes:
    if path.is_symlink() or not stat.S_ISREG(path.stat().st_mode):
        raise EvidenceError("nonregular_file")
    with path.open("rb") as stream:
        body = stream.read(limit + 1)
    if len(body) > limit:
        raise EvidenceError("file_limit")
    return body


def verify(directory: Path) -> dict:
    # This is an offline verifier for a quiescent capture directory. Concurrent
    # hostile filesystem mutation is outside its trust boundary.
    if directory.is_symlink() or not directory.is_dir():
        raise EvidenceError("invalid_directory")
    raw = bounded_read(directory / "manifest.json", MAX_MANIFEST_BYTES)
    return verify_manifest(directory, raw)


def verify_manifest(directory: Path, raw: bytes) -> dict:
    """Verify a pending manifest before an owning writer publishes it."""
    if len(raw) > MAX_MANIFEST_BYTES:
        raise EvidenceError("file_limit")
    manifest = json.loads(raw.decode("utf-8"), object_pairs_hook=object_pairs)
    if not isinstance(manifest, dict) or set(manifest) != {"schema", "receipts"} or manifest["schema"] not in ("healthbank.response-evidence.v1", "healthbank.response-evidence.v2"):
        raise EvidenceError("manifest_schema")
    receipts = manifest["receipts"]
    if not isinstance(receipts, list) or not 1 <= len(receipts) <= MAX_RECEIPTS:
        raise EvidenceError("receipt_limit")
    seen = set()
    source_count = 0
    batch_identity = None
    declared_total = 0
    for receipt in receipts:
        fields = {"id", "parent_id", "bytes", "sha256"}
        if manifest["schema"] == "healthbank.response-evidence.v2":
            fields.add("source")
        if not isinstance(receipt, dict) or set(receipt) != fields:
            raise EvidenceError("receipt_schema")
        rid, parent = receipt["id"], receipt["parent_id"]
        if not isinstance(rid, str) or not IDENTIFIER.fullmatch(rid) or rid in seen:
            raise EvidenceError("receipt_identity")
        # Parents must precede children: no dangling references or cycles.
        if parent is not None and (not isinstance(parent, str) or parent not in seen):
            raise EvidenceError("receipt_parent")
        seen.add(rid)
        source = receipt.get("source")
        validate_source(source)
        if source is not None:
            source_count += 1
            identity = source_identity(source)
            if batch_identity is not None and identity != batch_identity:
                raise EvidenceError("source_batch_mismatch")
            batch_identity = identity
        size, digest = receipt["bytes"], receipt["sha256"]
        if type(size) is not int or not 0 <= size <= MAX_RESPONSE_BYTES:
            raise EvidenceError("response_limit")
        if not isinstance(digest, str) or not DIGEST.fullmatch(digest):
            raise EvidenceError("digest_format")
        declared_total += size
        if declared_total > MAX_TOTAL_BYTES:
            raise EvidenceError("total_limit")
    total = 0
    for receipt in receipts:
        # Paths are derived from strict receipt IDs, never URLs or source names.
        # Identical responses retain separate acquisition receipts and files.
        body = bounded_read(directory / (receipt["id"] + ".body"), receipt["bytes"])
        if len(body) != receipt["bytes"] or hashlib.sha256(body).hexdigest() != receipt["sha256"]:
            raise EvidenceError("body_mismatch")
        total += len(body)
    return {"status": "verified", "receipts": len(receipts), "bytes": total,
            "receipts_with_source": source_count,
            "source_authenticity_verified": False, "source_completeness_verified": False}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    try:
        result = verify(args.directory)
    except EvidenceError as exc:
        result = {"status": "failed", "error_code": str(exc)}
    except (OSError, UnicodeError, ValueError, RecursionError):
        result = {"status": "failed", "error_code": "unreadable_evidence"}
    print(json.dumps(result))
    return 0 if result["status"] == "verified" else 1


if __name__ == "__main__":
    raise SystemExit(main())
