#!/usr/bin/env python3
"""Reviewed laboratory initial-response gate for private research capture.

Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.
No login, network request, clinical projection or automatic schema expansion.
"""

import io
import json
import re
from collections import Counter
from datetime import date

from response_evidence import CaptureWriter
import verify_response_evidence as evidence

ROOT_FIELDS = {"counts", "date_select", "edate", "remark_EDate", "remark_SDate",
               "sP_IHKE3409S01_Data", "sP_IHKE3409S02_Data", "sP_IHKE3409S03_Data", "sdate"}
ROW_FIELDS = {"assaY_ITEM_NAME", "assaY_MARK", "assaY_UPLOAD_DATE", "assaY_VALUE",
              "assay_shortvalue", "consulT_VALUE", "funC_DATE", "hosP_ABBR", "hosP_ID",
              "hosp_url", "orI_TYPE", "orI_TYPE_NAME", "ordeR_CODE", "ordeR_NAME",
              "order_shortname", "reaL_INSPECT_DATE", "rownum", "short_CONSULT_VALUE",
              "show_ALL", "uniT_DATA"}
CAPABILITY = re.compile(r"(?i)(?:bearer\s+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.|-----BEGIN .*PRIVATE KEY|(?:token|password|authorization|sessionid|cookie)\s*[=:])")


def scalar(value, *, hospital_url=False, hospital_code=None):
    if value is None or type(value) in (bool, int, float):
        return
    if not isinstance(value, str) or len(value.encode("utf-8")) > 65536:
        raise evidence.EvidenceError("lab_value_shape")
    if CAPABILITY.search(value):
        raise evidence.EvidenceError("lab_possible_capability")
    if hospital_url and value:
        match = re.fullmatch(r"https://info\.nhi\.gov\.tw/inae1000/inae1000s03\?id=([0-9]{10})", value)
        if not match or match[1] != hospital_code:
            raise evidence.EvidenceError("lab_unreviewed_url")
        return
    if "://" in value:
        raise evidence.EvidenceError("lab_unreviewed_url")


def reject_constant(value):
    raise evidence.EvidenceError("lab_invalid_json")


def validate_initial(body: bytes):
    if not isinstance(body, bytes) or len(body) > evidence.MAX_RESPONSE_BYTES:
        raise evidence.EvidenceError("response_limit")
    try:
        value = json.loads(body.decode("utf-8-sig"), object_pairs_hook=evidence.object_pairs,
                           parse_constant=reject_constant)
    except (UnicodeError, ValueError, RecursionError) as exc:
        if isinstance(exc, evidence.EvidenceError):
            raise
        raise evidence.EvidenceError("lab_invalid_json") from None
    if not isinstance(value, dict) or set(value) != ROOT_FIELDS:
        raise evidence.EvidenceError("lab_unreviewed_schema")
    for key in ("counts", "edate", "remark_EDate", "remark_SDate", "sdate"):
        scalar(value[key])
    arrays = {"date_select": None, "sP_IHKE3409S01_Data": {"text", "value"},
              "sP_IHKE3409S02_Data": ROW_FIELDS,
              "sP_IHKE3409S03_Data": {"assaY_ITEM_NAME", "rownum"}}
    for key, allowed in arrays.items():
        rows = value[key]
        if not isinstance(rows, list) or len(rows) > 50000:
            raise evidence.EvidenceError("lab_collection_shape")
        for row in rows:
            if allowed is None:
                scalar(row)
                continue
            if not isinstance(row, dict) or not set(row) <= allowed:
                raise evidence.EvidenceError("lab_unreviewed_schema")
            for field, item in row.items():
                scalar(item, hospital_url=field == "hosp_url", hospital_code=row.get("hosP_ID"))
    # Deliberately return no medical values or inferred completeness.


def validate_search(body: bytes):
    if not isinstance(body, bytes) or len(body) > evidence.MAX_RESPONSE_BYTES:
        raise evidence.EvidenceError("response_limit")
    # Reuse the reviewed row gate without changing the bytes later saved.
    try:
        rows = json.loads(body.decode("utf-8-sig"), object_pairs_hook=evidence.object_pairs,
                          parse_constant=reject_constant)
    except (UnicodeError, ValueError, RecursionError):
        raise evidence.EvidenceError("lab_invalid_json") from None
    if len(body) > evidence.MAX_RESPONSE_BYTES or not isinstance(rows, list):
        raise evidence.EvidenceError("lab_collection_shape")
    if len(rows) > 50000:
        raise evidence.EvidenceError("lab_collection_shape")
    for row in rows:
        if not isinstance(row, dict) or not set(row) <= ROW_FIELDS:
            raise evidence.EvidenceError("lab_unreviewed_schema")
        for field, item in row.items():
            scalar(item, hospital_url=field == "hosp_url", hospital_code=row.get("hosP_ID"))


class JSONNumber(str):
    """Keep original number lexemes distinct from strings during reconciliation."""


def exact_value(value):
    if isinstance(value, JSONNumber):
        return ("number", str(value))
    if isinstance(value, dict):
        return ("object", tuple(sorted((key, exact_value(item)) for key, item in value.items())))
    if isinstance(value, list):
        return ("array", tuple(exact_value(item) for item in value))
    return (type(value).__name__, value)


def reconcile(initial: bytes, searched: bytes, start: str, end: str) -> dict:
    validate_initial(initial)
    validate_search(searched)
    before = json.loads(initial.decode("utf-8-sig"), parse_int=JSONNumber, parse_float=JSONNumber)
    after = json.loads(searched.decode("utf-8-sig"), parse_int=JSONNumber, parse_float=JSONNumber)
    expected = Counter(exact_value(row) for row in before["sP_IHKE3409S02_Data"])
    received = Counter(exact_value(row) for row in after)
    missing = sum((expected - received).values())
    source_start, source_end = before["sdate"], before["edate"]
    bounds_known = all(isinstance(v, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", v)
                       for v in (source_start, source_end))
    if bounds_known:
        try:
            date.fromisoformat(source_start)
            date.fromisoformat(source_end)
        except ValueError:
            bounds_known = False
    contains = bounds_known and start <= source_start <= source_end <= end
    count_value = before["counts"]
    known_count = None
    count_basis = "not_supplied" if count_value is None else "invalid_source_count"
    if isinstance(count_value, str) and re.fullmatch(r"[0-9]{1,12}", count_value):
        known_count = int(count_value)
        count_basis = ("same_interval" if (start, end) == (source_start, source_end)
                       else "containing_interval_minimum") if contains else "not_comparable"
    count_check = "not_verified"
    if known_count is not None:
        if known_count < sum(expected.values()):
            count_check = "contradicts_initial_rows"
        elif count_basis == "same_interval":
            count_check = "equal" if len(after) == known_count else "mismatch"
        elif count_basis == "containing_interval_minimum":
            count_check = "minimum_satisfied" if len(after) >= known_count else "below_minimum"
    return {"initial_rows": sum(expected.values()), "search_rows": len(after),
            "initial_rows_missing_with_multiplicity": missing,
            "search_contains_initial_interval": bool(contains),
            "row_retention": ("matched" if missing == 0 else "mismatch") if contains else "not_comparable",
            "initial_reported_count": known_count, "count_basis": count_basis,
            "count_check": count_check,
            "source_completeness_verified": False}


def save_initial(writer: CaptureWriter, body: bytes, source: dict) -> str:
    validate_initial(body)
    if (source.get("origin") != "https://myhealthbank.nhi.gov.tw"
            or source.get("operation") != "lab_initial" or source.get("method") != "GET"
            or source.get("execution") != "user_device" or source.get("http_status") != 200):
        raise evidence.EvidenceError("lab_capture_source")
    return writer.append(io.BytesIO(body), source=source)
