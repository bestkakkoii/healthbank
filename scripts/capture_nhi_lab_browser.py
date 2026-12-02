#!/usr/bin/env python3
"""Capture authorized initial/date-search laboratory responses in local Orca Browser.

Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT.
Research adapter, not a general-user integration or proof of complete history.
"""

import argparse
import base64
import hashlib
import io
import json
import re
from pathlib import Path
import subprocess
import uuid

from nhi_lab_evidence import validate_initial, validate_search, reconcile
from response_evidence import CaptureWriter
import verify_response_evidence as evidence

EXPRESSION = r'''(async()=>{
if(location.origin!=="https://myhealthbank.nhi.gov.tw")return {error:"wrong_origin"};
const token=sessionStorage.getItem("token");
if(!token||token==="null")return {error:"login_required"};
try{const claims=JSON.parse(atob(token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/")));
 if(typeof claims.exp==="number"&&claims.exp*1000<=Date.now())return {error:"login_expired"};
}catch{}
const responses=[];
async function read(url){
if(sessionStorage.getItem("token")!==token)return {error:"session_changed"};
const controller=new AbortController();
const timer=setTimeout(()=>controller.abort(),15000);
const started=new Date().toISOString();
try{
 const r=await fetch(url,{
   method:"GET",credentials:"same-origin",redirect:"error",cache:"no-store",
   headers:{Authorization:"Bearer "+token,Accept:"application/json"},signal:controller.signal});
 if(r.status!==200)return {error:"upstream_http_"+r.status};
 if(!r.headers.get("content-type")?.toLowerCase().includes("application/json"))return {error:"response_type"};
 if(!r.body)return {error:"missing_body"};
 const reader=r.body.getReader(),chunks=[];let size=0;
 try{while(true){const item=await reader.read();if(item.done)break;
   size+=item.value.byteLength;if(size>16777216){await reader.cancel();return {error:"response_limit"};}
   chunks.push(item.value);
 }}finally{reader.releaseLock();}
 if(sessionStorage.getItem("token")!==token)return {error:"session_changed"};
 const bytes=new Uint8Array(size);let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 let binary="";for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
 return {body:btoa(binary),started_at:started,received_at:new Date().toISOString(),http_status:r.status};
}catch(e){return {error:controller.signal.aborted?"request_timeout":"request_failed"};}
finally{clearTimeout(timer);}
}
for(const url of __REQUESTS__){const response=await read(url);responses.push(response);if(response.error)break;}
return {responses};
})()'''


def capture(cli: Path, page: str, destination: Path, start: str | None = None, end: str | None = None) -> dict:
    requests = [{"path": "/api/ihke3000/ihke3409s01/page_load", "query": {}}]
    if start is not None or end is not None:
        requests[0]["query"] = {"s_type": "", "s_sort": "A1", "s_date": "", "e_date": "",
                                  "nowPage": "1", "pageDataCount": "50"}
        requests.append({"path": "/api/ihke3000/ihke3409s01/search", "query": {
            "s_type": "", "s_sort": "A1", "s_date": start, "e_date": end}})
    request_data = [evidence.request_bytes(request) for request in requests]
    urls = [raw.decode("ascii")[4:] for raw in request_data]
    expression = EXPRESSION.replace("__REQUESTS__", json.dumps(urls))
    # subprocess output contains private bytes: never echo it, log it, or include
    # CalledProcessError/stdout/stderr in diagnostics.
    result = subprocess.run([str(cli), "eval", "--page", page, "--expression", expression, "--json"],
                            capture_output=True, timeout=45, check=False)
    if result.returncode or len(result.stdout) > 48 * 1024 * 1024:
        raise evidence.EvidenceError("browser_capture_failed")
    envelope = json.loads(result.stdout)
    if envelope.get("ok") is not True:
        raise evidence.EvidenceError("browser_capture_failed")
    payload = json.loads(envelope["result"]["result"])
    responses = payload.get("responses", [payload])
    if not isinstance(responses, list) or not 1 <= len(responses) <= len(requests):
        raise evidence.EvidenceError("browser_capture_failed")
    generation = uuid.uuid4().hex
    writer, parent = None, None
    bodies = []
    failure = None
    for index, response in enumerate(responses):
        try:
            if "error" in response:
                allowed = {"wrong_origin", "login_required", "login_expired", "upstream_status", "response_type", "missing_body",
                           "response_limit", "session_changed", "request_timeout", "request_failed"}
                code = response["error"]
                if not isinstance(code, str) or (code not in allowed and not re.fullmatch(r"upstream_http_[1-5][0-9]{2}", code)):
                    code = "browser_capture_failed"
                raise evidence.EvidenceError(code)
            body = base64.b64decode(response["body"], validate=True)
            (validate_initial if index == 0 else validate_search)(body)
            source = {"origin": "https://myhealthbank.nhi.gov.tw", "operation": "lab_initial" if index == 0 else "lab_search",
                      "method": "GET", "execution": "user_device", "generation": generation,
                      "started_at": response["started_at"], "received_at": response["received_at"],
                      "http_status": response["http_status"], "request": requests[index],
                      "request_sha256": hashlib.sha256(request_data[index]).hexdigest()}
            evidence.validate_source(source)
            if source["http_status"] != 200:
                raise evidence.EvidenceError("upstream_status")
            if writer is None:
                writer = CaptureWriter(destination)
            parent = writer.append(io.BytesIO(body), source=source, parent_id=parent)
            bodies.append(body)
        except evidence.EvidenceError as exc:
            failure = str(exc)
            break
    if writer is None:
        raise evidence.EvidenceError(failure or "browser_capture_failed")
    writer.publish()
    result = evidence.verify(destination)
    result["acquisition_status"] = "captured" if len(bodies) == len(requests) else "partial"
    if result["acquisition_status"] == "partial":
        result["error_code"] = failure or "missing_response"
    report = {"schema": "healthbank.lab-acquisition.v1", "requests": requests, **result}
    if len(bodies) == 2:
        report["reconciliation"] = reconcile(bodies[0], bodies[1], start, end)
        reconciliation = report["reconciliation"]
        result["row_retention"] = reconciliation["row_retention"]
        result["count_check"] = reconciliation["count_check"]
        inconsistent = (result["row_retention"] == "mismatch" or result["count_check"] in
                        {"mismatch", "below_minimum", "contradicts_initial_rows"})
        result["data_consistency"] = ("inconsistent" if inconsistent else
            "checked" if result["row_retention"] == "matched" and result["count_check"] in {"equal", "minimum_satisfied"}
            else "unverified")
        report["data_consistency"] = result["data_consistency"]
    report["manifest_sha256"] = hashlib.sha256((destination / "manifest.json").read_bytes()).hexdigest()
    with (destination / "acquisition.json").open("x", encoding="utf-8") as stream:
        json.dump(report, stream, indent=2)
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--orca", required=True, type=Path)
    parser.add_argument("--page", required=True)
    parser.add_argument("--destination", required=True, type=Path)
    parser.add_argument("--start-date")
    parser.add_argument("--end-date")
    args = parser.parse_args()
    try:
        result = capture(args.orca, args.page, args.destination, args.start_date, args.end_date)
    except evidence.EvidenceError as exc:
        result = {"status": "failed", "error_code": str(exc)}
    except (OSError, ValueError, KeyError, TypeError, RecursionError, subprocess.TimeoutExpired):
        result = {"status": "failed", "error_code": "browser_capture_failed"}
    print(json.dumps(result))
    if result.get("data_consistency") == "inconsistent":
        return 2
    return 0 if result["status"] == "verified" and result.get("acquisition_status") == "captured" else 1


if __name__ == "__main__":
    raise SystemExit(main())
