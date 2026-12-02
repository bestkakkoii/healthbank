#!/usr/bin/env python3
"""Synthetic private-response evidence tests; no network or patient data.

Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.
"""

import hashlib
import io
import base64
from contextlib import redirect_stdout
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

import verify_response_evidence as evidence
from response_evidence import CaptureWriter
import nhi_lab_evidence as lab_evidence
import capture_nhi_lab_browser as browser_capture


def synthetic_source():
    return {"origin": "synthetic", "operation": "synthetic_list", "method": "GET",
            "execution": "synthetic", "generation": "1" * 32,
            "started_at": "2026-10-29T00:00:00Z", "received_at": "2026-10-29T00:00:01Z",
            "http_status": 200, "request_sha256": hashlib.sha256(b"synthetic request").hexdigest()}


def synthetic_lab_initial():
    return {"counts": 2, "date_select": [], "edate": "2026/10/29", "remark_EDate": "",
            "remark_SDate": "", "sdate": "2020/01/01", "sP_IHKE3409S01_Data": [],
            "sP_IHKE3409S02_Data": [{"hosP_ID": "synthetic", "assaY_VALUE": None},
                                    {"hosP_ID": "synthetic", "assaY_VALUE": None}],
            "sP_IHKE3409S03_Data": []}


class LabEvidenceTests(unittest.TestCase):
    def test_counts_only_apply_to_their_observed_interval(self):
        initial = synthetic_lab_initial()
        initial.update(sdate="2020-01-01", edate="2026-10-29")
        searched = json.dumps(initial["sP_IHKE3409S02_Data"]).encode()
        for start, count, basis, check in [
                ("2020-01-01", 2, "same_interval", "equal"),
                ("2020-01-01", 3, "same_interval", "mismatch"),
                ("1912-01-01", "2", "containing_interval_minimum", "minimum_satisfied"),
                ("1912-01-01", 3, "containing_interval_minimum", "below_minimum"),
                ("2025-01-01", 2, "not_comparable", "not_verified"),
                ("2020-01-01", 1, "same_interval", "contradicts_initial_rows"),
                ("2020-01-01", None, "not_supplied", "not_verified"),
                ("2020-01-01", True, "invalid_source_count", "not_verified")]:
            initial["counts"] = count
            result = lab_evidence.reconcile(json.dumps(initial).encode(), searched, start, "2026-10-29")
            self.assertEqual((result["count_basis"], result["count_check"]), (basis, check))
            self.assertFalse(result["source_completeness_verified"])

    def test_equal_count_does_not_hide_replaced_duplicate(self):
        initial = synthetic_lab_initial()
        initial.update(sdate="2020-01-01", edate="2026-10-29")
        searched = json.loads(json.dumps(initial["sP_IHKE3409S02_Data"]))
        searched[1]["assaY_VALUE"] = "synthetic replacement"
        result = lab_evidence.reconcile(json.dumps(initial).encode(), json.dumps(searched).encode(), "2020-01-01", "2026-10-29")
        self.assertEqual(result["count_check"], "equal")
        self.assertEqual(result["row_retention"], "mismatch")
        self.assertFalse(result["source_completeness_verified"])

    def test_reconciliation_preserves_duplicate_multiplicity_and_types(self):
        initial = synthetic_lab_initial()
        initial.update(sdate="2020-01-01", edate="2026-10-29")
        body = json.dumps(initial).encode()
        searched = json.dumps(initial["sP_IHKE3409S02_Data"]).encode()
        self.assertEqual(lab_evidence.reconcile(body, searched, "1912-01-01", "2026-10-29")["row_retention"], "matched")
        missing = json.dumps(initial["sP_IHKE3409S02_Data"][:1]).encode()
        self.assertEqual(lab_evidence.reconcile(body, missing, "1912-01-01", "2026-10-29")["initial_rows_missing_with_multiplicity"], 1)
        self.assertNotEqual(lab_evidence.exact_value(lab_evidence.JSONNumber("1")), lab_evidence.exact_value("1"))
        self.assertNotEqual(lab_evidence.exact_value(lab_evidence.JSONNumber("1.0")), lab_evidence.exact_value(lab_evidence.JSONNumber("1")))
        self.assertNotEqual(lab_evidence.exact_value({"x": None}), lab_evidence.exact_value({}))
        self.assertEqual(lab_evidence.reconcile(body, searched, "2025-01-01", "2026-10-29")["row_retention"], "not_comparable")

    def test_only_observed_public_hospital_lookup_matches_same_row_code(self):
        value = synthetic_lab_initial()
        row = value["sP_IHKE3409S02_Data"][0]
        row["hosP_ID"] = "0000000000"
        row["hosp_url"] = "https://info.nhi.gov.tw/inae1000/inae1000s03?id=0000000000"
        lab_evidence.validate_initial(json.dumps(value).encode())
        for suffix in ["&token=synthetic", "#synthetic"]:
            row["hosp_url"] += suffix
            with self.assertRaisesRegex(evidence.EvidenceError, "lab_(unreviewed_url|possible_capability)"):
                lab_evidence.validate_initial(json.dumps(value).encode())
            row["hosp_url"] = row["hosp_url"][:-len(suffix)]
        row["hosP_ID"] = "0000000001"
        with self.assertRaisesRegex(evidence.EvidenceError, "lab_unreviewed_url"):
            lab_evidence.validate_initial(json.dumps(value).encode())

    def test_initial_body_saved_exactly_with_unprojected_fields(self):
        body = json.dumps(synthetic_lab_initial(), indent=2).encode() + b"\r\n"
        source = synthetic_source()
        source.update(origin="https://myhealthbank.nhi.gov.tw", execution="user_device", operation="lab_initial")
        with tempfile.TemporaryDirectory() as directory:
            writer = CaptureWriter(Path(directory) / "capture")
            rid = lab_evidence.save_initial(writer, body, source)
            writer.publish()
            self.assertEqual((writer.directory / (rid + ".body")).read_bytes(), body)
            self.assertEqual(evidence.verify(writer.directory)["receipts"], 1)

    def test_unknown_fields_are_not_silently_dropped_or_saved(self):
        value = synthetic_lab_initial()
        value["sP_IHKE3409S02_Data"][0]["new_field"] = "synthetic"
        with tempfile.TemporaryDirectory() as directory:
            writer = CaptureWriter(Path(directory) / "capture")
            with self.assertRaisesRegex(evidence.EvidenceError, "lab_unreviewed_schema"):
                lab_evidence.save_initial(writer, json.dumps(value).encode(), synthetic_source())
            self.assertEqual(list(writer.directory.iterdir()), [])

    def test_login_shape_and_duplicate_keys_rejected(self):
        for body in [b'{"token":"synthetic"}', b'{"counts":1,"counts":2}', b'{"counts":NaN}']:
            with self.assertRaises(evidence.EvidenceError):
                lab_evidence.validate_initial(body)

    def test_capability_and_unreviewed_url_rejected_in_medical_fields(self):
        for field, text in [("assaY_VALUE", "Bearer synthetic"),
                ("assaY_VALUE", "https://example.com/secret"),
                ("hosp_url", "https://example.com/?token=synthetic"),
                ("hosp_url", "https://user:password@example.com/")]:
            value = synthetic_lab_initial()
            value["sP_IHKE3409S02_Data"][0][field] = text
            with self.assertRaises(evidence.EvidenceError):
                lab_evidence.validate_initial(json.dumps(value).encode())

    def test_wrong_source_does_not_write(self):
        with tempfile.TemporaryDirectory() as directory:
            writer = CaptureWriter(Path(directory) / "capture")
            with self.assertRaisesRegex(evidence.EvidenceError, "lab_capture_source"):
                lab_evidence.save_initial(writer, json.dumps(synthetic_lab_initial()).encode(), synthetic_source())
            self.assertEqual(list(writer.directory.iterdir()), [])


class BrowserCaptureTests(unittest.TestCase):
    def test_inconsistent_rows_are_saved_but_cli_reports_nonzero(self):
        initial = synthetic_lab_initial()
        initial.update(sdate="2020-01-01", edate="2026-10-29")
        changed = json.loads(json.dumps(initial["sP_IHKE3409S02_Data"]))
        changed[1]["assaY_VALUE"] = "synthetic replacement"
        responses = [{"body": base64.b64encode(json.dumps(value).encode()).decode(),
                      "started_at": "2026-10-29T00:00:00Z", "received_at": "2026-10-29T00:00:01Z", "http_status": 200}
                     for value in [initial, changed]]
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "capture"
            with patch.object(browser_capture.subprocess, "run", return_value=self.envelope({"responses": responses})):
                result = browser_capture.capture(Path("synthetic"), "page", target, "2020-01-01", "2026-10-29")
            self.assertEqual(result["count_check"], "equal")
            self.assertEqual(result["data_consistency"], "inconsistent")
            self.assertEqual(evidence.verify(target)["receipts"], 2)
            output = io.StringIO()
            with patch.object(sys, "argv", ["capture", "--orca", "synthetic", "--page", "page", "--destination", str(target)]), \
                    patch.object(browser_capture, "capture", return_value=result), redirect_stdout(output):
                self.assertEqual(browser_capture.main(), 2)
            self.assertEqual(json.loads(output.getvalue())["data_consistency"], "inconsistent")
            self.assertNotIn("synthetic replacement", output.getvalue())

    def envelope(self, payload):
        return subprocess.CompletedProcess([], 0, json.dumps({"ok": True, "result": {
            "result": json.dumps(payload)}}).encode(), b"")

    def test_transport_to_private_receipt_preserves_bytes(self):
        body = json.dumps(synthetic_lab_initial(), indent=2).encode()
        payload = {"body": base64.b64encode(body).decode(), "started_at": "2026-10-29T00:00:00Z",
                   "received_at": "2026-10-29T00:00:01Z", "http_status": 200}
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "capture"
            with patch.object(browser_capture.subprocess, "run", return_value=self.envelope(payload)) as run:
                result = browser_capture.capture(Path("synthetic-orca"), "synthetic-page", target)
            self.assertEqual(result["receipts"], 1)
            self.assertEqual(next(target.glob("*.body")).read_bytes(), body)
            self.assertEqual(run.call_args.kwargs["timeout"], 45)
            self.assertEqual(run.call_count, 1)

    def test_session_change_never_creates_capture_directory(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "capture"
            with patch.object(browser_capture.subprocess, "run", return_value=self.envelope({"error": "session_changed"})):
                with self.assertRaisesRegex(evidence.EvidenceError, "session_changed"):
                    browser_capture.capture(Path("synthetic-orca"), "synthetic-page", target)
            self.assertFalse(target.exists())

    def test_unreviewed_body_is_not_saved(self):
        payload = {"body": base64.b64encode(b'{"token":"synthetic"}').decode()}
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "capture"
            with patch.object(browser_capture.subprocess, "run", return_value=self.envelope(payload)):
                with self.assertRaisesRegex(evidence.EvidenceError, "lab_unreviewed_schema"):
                    browser_capture.capture(Path("synthetic-orca"), "synthetic-page", target)
            self.assertFalse(target.exists())

    def test_pair_retains_request_bounds_same_generation_and_parent(self):
        initial = synthetic_lab_initial()
        initial.update(sdate="2020-01-01", edate="2026-10-29")
        responses = [{"body": base64.b64encode(json.dumps(value).encode()).decode(),
                      "started_at": "2026-10-29T00:00:00Z", "received_at": "2026-10-29T00:00:01Z", "http_status": 200}
                     for value in [initial, initial["sP_IHKE3409S02_Data"]]]
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "capture"
            with patch.object(browser_capture.subprocess, "run", return_value=self.envelope({"responses": responses})):
                result = browser_capture.capture(Path("synthetic"), "page", target, "1912-01-01", "2026-10-29")
            self.assertEqual(result["row_retention"], "matched")
            receipts = json.loads((target / "manifest.json").read_text())["receipts"]
            self.assertEqual(receipts[1]["parent_id"], receipts[0]["id"])
            self.assertEqual(receipts[1]["source"]["generation"], receipts[0]["source"]["generation"])
            self.assertEqual(receipts[1]["source"]["request"]["query"]["s_date"], "1912-01-01")
            manifest_path = target / "manifest.json"
            manifest = json.loads(manifest_path.read_text())
            manifest["receipts"][1]["source"]["request"]["query"]["s_date"] = "1913-01-01"
            manifest_path.write_text(json.dumps(manifest))
            with self.assertRaisesRegex(evidence.EvidenceError, "request_digest"):
                evidence.verify(target)

    def test_search_failure_preserves_initial_and_records_partial(self):
        response = {"body": base64.b64encode(json.dumps(synthetic_lab_initial()).encode()).decode(),
                    "started_at": "2026-10-29T00:00:00Z", "received_at": "2026-10-29T00:00:01Z", "http_status": 200}
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "capture"
            with patch.object(browser_capture.subprocess, "run", return_value=self.envelope({"responses": [response, {"error": "session_changed"}]})):
                result = browser_capture.capture(Path("synthetic"), "page", target, "1912-01-01", "2026-10-29")
            self.assertEqual(result["acquisition_status"], "partial")
            self.assertEqual(result["error_code"], "session_changed")
            self.assertEqual(evidence.verify(target)["receipts"], 1)
            self.assertEqual(json.loads((target / "acquisition.json").read_text())["acquisition_status"], "partial")

    def test_bad_bounds_and_credentials_never_reach_browser(self):
        with patch.object(browser_capture.subprocess, "run") as run:
            for start, end in [("2026-02-30", "2026-10-29"), ("2026-10-29", "1912-01-01"), (None, "2026-10-29")]:
                with self.assertRaises(evidence.EvidenceError):
                    browser_capture.capture(Path("synthetic"), "page", Path("unused"), start, end)
            run.assert_not_called()
        with self.assertRaises(evidence.EvidenceError):
            evidence.request_bytes({"path": "/api/ihke3000/ihke3409s01/page_load", "query": {"token": "synthetic"}})

    def test_upstream_http_status_is_preserved_without_free_text(self):
        with tempfile.TemporaryDirectory() as directory:
            for code, expected in [("upstream_http_401", "upstream_http_401"),
                                   ("upstream_http_503", "upstream_http_503"),
                                   ("upstream_http_401 private text", "browser_capture_failed")]:
                with patch.object(browser_capture.subprocess, "run", return_value=self.envelope({"error": code})):
                    with self.assertRaisesRegex(evidence.EvidenceError, expected):
                        browser_capture.capture(Path("synthetic"), "page", Path(directory) / "capture")



class ResponseEvidenceTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.manifest = {"schema": "healthbank.response-evidence.v1", "receipts": []}

    def add(self, rid, body, parent=None):
        self.manifest["receipts"].append({"id": rid, "parent_id": parent,
            "bytes": len(body), "sha256": hashlib.sha256(body).hexdigest()})
        (self.root / (rid + ".body")).write_bytes(body)

    def save(self):
        (self.root / "manifest.json").write_text(json.dumps(self.manifest), encoding="utf-8")

    def test_exact_bytes_and_duplicate_events_survive(self):
        body = b' {"unknown":null,"rows":[{"x":1},{"x":1}],"text":"synthetic"} \r\n'
        self.add("initial", body)
        self.add("search", body, "initial")
        self.save()
        result = evidence.verify(self.root)
        self.assertEqual(result["receipts"], 2)
        self.assertEqual(result["bytes"], 2 * len(body))
        self.assertFalse(result["source_completeness_verified"])
        (self.root / "search.body").write_bytes(body.replace(b"null", b"true"))
        with self.assertRaisesRegex(evidence.EvidenceError, "body_mismatch"):
            evidence.verify(self.root)

    def test_truncation_and_oversize_are_not_accepted(self):
        self.add("one", b"abc")
        self.save()
        for body, code in [(b"ab", "body_mismatch"), (b"abcd", "file_limit")]:
            (self.root / "one.body").write_bytes(body)
            with self.assertRaisesRegex(evidence.EvidenceError, code):
                evidence.verify(self.root)

    def test_duplicate_ids_dangling_parents_and_paths_fail(self):
        self.add("one", b"[]")
        self.add("two", b"[]", "one")
        for key, value, code in [("id", "one", "receipt_identity"),
                ("id", "../outside", "receipt_identity"),
                ("parent_id", "two", "receipt_parent"),
                ("parent_id", "missing", "receipt_parent")]:
            original = self.manifest["receipts"][1][key]
            self.manifest["receipts"][1][key] = value
            self.save()
            with self.assertRaisesRegex(evidence.EvidenceError, code):
                evidence.verify(self.root)
            self.manifest["receipts"][1][key] = original

    def test_manifest_cannot_smuggle_headers_or_duplicate_keys(self):
        self.add("one", b"[]")
        self.manifest["receipts"][0]["authorization"] = "synthetic"
        self.save()
        with self.assertRaisesRegex(evidence.EvidenceError, "receipt_schema"):
            evidence.verify(self.root)
        (self.root / "manifest.json").write_text('{"schema":1,"schema":2}')
        with self.assertRaisesRegex(evidence.EvidenceError, "duplicate_key"):
            evidence.verify(self.root)

    def test_declared_bounds_fail_before_reading_bodies(self):
        self.add("one", b"[]")
        for size in [True, -1, evidence.MAX_RESPONSE_BYTES + 1]:
            self.manifest["receipts"][0]["bytes"] = size
            self.save()
            with self.assertRaisesRegex(evidence.EvidenceError, "response_limit"):
                evidence.verify(self.root)

    def test_cli_failure_does_not_print_private_content_or_path(self):
        (self.root / "manifest.json").write_text('synthetic-private-marker')
        result = subprocess.run([sys.executable, str(Path(evidence.__file__)), str(self.root)],
                                capture_output=True, text=True, check=False)
        self.assertEqual(result.returncode, 1)
        self.assertEqual(json.loads(result.stdout), {"status": "failed", "error_code": "unreadable_evidence"})
        self.assertEqual(result.stderr, "")
        self.assertNotIn(str(self.root), result.stdout)
        self.assertNotIn("private-marker", result.stdout)

    def test_total_budget_counts_duplicate_events(self):
        self.add("one", b"abcd")
        self.add("two", b"abcd")
        self.save()
        with patch.object(evidence, "MAX_TOTAL_BYTES", 7):
            with self.assertRaisesRegex(evidence.EvidenceError, "total_limit"):
                evidence.verify(self.root)

    def test_missing_file_fails_with_content_free_cli_error(self):
        self.add("one", b"[]")
        self.save()
        (self.root / "one.body").unlink()
        result = subprocess.run([sys.executable, str(Path(evidence.__file__)), str(self.root)],
                                capture_output=True, text=True, check=False)
        self.assertEqual(result.returncode, 1)
        self.assertEqual(json.loads(result.stdout)["error_code"], "unreadable_evidence")
        self.assertEqual(result.stderr, "")

    def test_linked_body_is_rejected(self):
        self.add("one", b"[]")
        self.save()
        (self.root / "one.body").rename(self.root / "target.body")
        try:
            (self.root / "one.body").symlink_to(self.root / "target.body")
        except OSError:
            self.skipTest("Host does not permit creating a test symlink")
        with self.assertRaisesRegex(evidence.EvidenceError, "nonregular_file"):
            evidence.verify(self.root)


class CaptureWriterTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name) / "capture"

    def test_stream_publish_and_independent_verification(self):
        writer = CaptureWriter(self.root)
        body = b' {"unknown":null,"rows":[1,1]}\r\n'
        first = writer.append(io.BytesIO(body))
        second = writer.append(io.BytesIO(body), parent_id=first)
        self.assertNotEqual(first, second)
        self.assertFalse((self.root / "manifest.json").exists())
        result = writer.publish()
        self.assertEqual(result, evidence.verify(self.root))
        self.assertEqual(result["receipts"], 2)
        self.assertEqual((self.root / (second + ".body")).read_bytes(), body)
        with self.assertRaisesRegex(evidence.EvidenceError, "capture_not_open"):
            writer.append(io.BytesIO(b"late"))

    def test_oversize_aborts_without_publishing_or_retrying(self):
        writer = CaptureWriter(self.root)
        with patch.object(evidence, "MAX_RESPONSE_BYTES", 3):
            with self.assertRaisesRegex(evidence.EvidenceError, "capture_byte_limit"):
                writer.append(io.BytesIO(b"abcd"))
        self.assertEqual(writer.state, "failed")
        self.assertFalse((self.root / "manifest.json").exists())
        with self.assertRaisesRegex(evidence.EvidenceError, "capture_not_open"):
            writer.publish()

    def test_cancel_after_read_does_not_publish(self):
        writer = CaptureWriter(self.root)
        stream = io.BytesIO(b"synthetic")
        with self.assertRaisesRegex(evidence.EvidenceError, "capture_cancelled"):
            writer.append(stream, cancelled=lambda: stream.tell() > 0)
        self.assertEqual(writer.state, "failed")
        self.assertFalse((self.root / "manifest.json").exists())

    def test_io_failure_is_terminal_and_existing_capture_is_preserved(self):
        writer = CaptureWriter(self.root)
        class BrokenStream:
            def read(self, limit):
                raise OSError("synthetic")
        with self.assertRaises(OSError):
            writer.append(BrokenStream())
        with self.assertRaises(FileExistsError):
            CaptureWriter(self.root)
        self.assertEqual(writer.state, "failed")

    def test_tampered_saved_body_prevents_publication(self):
        writer = CaptureWriter(self.root)
        rid = writer.append(io.BytesIO(b"abc"))
        (self.root / (rid + ".body")).write_bytes(b"xyz")
        with self.assertRaisesRegex(evidence.EvidenceError, "body_mismatch"):
            writer.publish()
        self.assertFalse((self.root / "manifest.json").exists())

    def test_manifest_collision_never_overwrites_existing_bytes(self):
        writer = CaptureWriter(self.root)
        writer.append(io.BytesIO(b"abc"))
        manifest = self.root / "manifest.json"
        manifest.write_bytes(b"synthetic-existing")
        with self.assertRaises(FileExistsError):
            writer.publish()
        self.assertEqual(manifest.read_bytes(), b"synthetic-existing")
        self.assertEqual(writer.state, "failed")

    def test_repository_destination_is_rejected(self):
        with self.assertRaisesRegex(evidence.EvidenceError, "private_directory_required"):
            CaptureWriter(Path(evidence.__file__).resolve().parents[1] / "synthetic-capture")

    def test_source_is_snapshotted_and_verified_with_body(self):
        writer = CaptureWriter(self.root)
        source = synthetic_source()
        rid = writer.append(io.BytesIO(b"[]"), source=source)
        source["operation"] = "caller_changed"
        result = writer.publish()
        manifest = json.loads((self.root / "manifest.json").read_text())
        self.assertEqual(manifest["schema"], "healthbank.response-evidence.v2")
        self.assertEqual(manifest["receipts"][0]["id"], rid)
        self.assertEqual(manifest["receipts"][0]["source"]["operation"], "synthetic_list")
        self.assertEqual(result["receipts_with_source"], 1)
        self.assertFalse(result["source_authenticity_verified"])

    def test_source_rejects_headers_tokens_and_invalid_times_before_body_read(self):
        for changes in [{"authorization": "synthetic"}, {"generation": "Bearer synthetic"},
                {"started_at": "2026-02-30T00:00:00Z"},
                {"received_at": "2026-10-28T00:00:00Z"}, {"http_status": True},
                {"origin": "https://example.com/private"}]:
            with self.subTest(changes=changes):
                source = synthetic_source()
                source.update(changes)
                writer = CaptureWriter(self.root.parent / ("invalid-" + str(len(list(self.root.parent.iterdir())))))
                stream = io.BytesIO(b"must not read")
                with self.assertRaises(evidence.EvidenceError):
                    writer.append(stream, source=source)
                self.assertEqual(stream.tell(), 0)
                self.assertEqual(list(writer.directory.iterdir()), [])

    def test_cross_generation_parent_prevents_publication(self):
        writer = CaptureWriter(self.root)
        source = synthetic_source()
        first = writer.append(io.BytesIO(b"[]"), source=source)
        source["generation"] = "2" * 32
        stream = io.BytesIO(b"[]")
        with self.assertRaisesRegex(evidence.EvidenceError, "source_batch_mismatch"):
            writer.append(stream, parent_id=first, source=source)
        self.assertEqual(stream.tell(), 0)
        with self.assertRaisesRegex(evidence.EvidenceError, "capture_not_open"):
            writer.publish()
        self.assertFalse((self.root / "manifest.json").exists())

    def test_verifier_independently_rejects_mixed_generations(self):
        writer = CaptureWriter(self.root)
        first = writer.append(io.BytesIO(b"[]"), source=synthetic_source())
        writer.append(io.BytesIO(b"[]"), parent_id=first, source=synthetic_source())
        writer.publish()
        path = self.root / "manifest.json"
        manifest = json.loads(path.read_text())
        manifest["receipts"][1]["source"]["generation"] = "2" * 32
        path.write_text(json.dumps(manifest))
        with self.assertRaisesRegex(evidence.EvidenceError, "source_batch_mismatch"):
            evidence.verify(self.root)


if __name__ == "__main__":
    unittest.main()
