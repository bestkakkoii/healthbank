# Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
"""Build and test the local fixture. Normal builds contain no service override."""
import json
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[3]
NHI = ROOT / "internal/nhi"
OUT = ROOT / ".tools/chain2"


def run(*args):
    subprocess.run(["go", *args], cwd=ROOT, check=True)


def main():
    OUT.mkdir(exist_ok=True, parents=True)
    (ROOT / ".tools/evidence/logs").mkdir(exist_ok=True, parents=True)
    source = (NHI / "pacing.go").read_text(encoding="utf-8")
    if source.count("p.base.RoundTrip(r)") != 1:
        raise RuntimeError("Connector changed, refusing to build")
    (OUT / "paced.go").write_text(
        source.replace("p.base.RoundTrip(r)", "chainFixture(r)"), encoding="utf-8"
    )
    overlay = OUT / "overlay.json"
    replacements = {str(NHI / "pacing.go"): str(OUT / "paced.go")}
    for name in ("chain_fixture.go", "chain_catalog_test.go"):
        replacements[str(NHI / name)] = str(NHI / "testdata" / name)
    replacements[str(ROOT / "internal/server/chain_parallel_test.go")] = str(NHI / "testdata/chain_parallel_test.go")
    overlay.write_text(json.dumps({"Replace": replacements}), encoding="utf-8")
    run("test", "-overlay", str(overlay), "-count=1", "-v", "./internal/nhi",
        "-run", "^TestSyntheticCatalog$")
    run("test", "-overlay", str(overlay), "-count=1", "-v", "./internal/server",
        "-run", "^TestSyntheticParallelClient$")
    run("build", "-overlay", str(overlay), "-ldflags", "-X main.version=synthetic-test",
        "-o", str(OUT / "synthetic-chain.exe"), "./cmd/healthbank")


if __name__ == "__main__":
    main()
