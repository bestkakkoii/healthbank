# Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
"""Check the fixture is linked only with an explicit test overlay."""
from pathlib import Path
import subprocess
import unittest


class TestFixtureIsolation(unittest.TestCase):
    def test_normal_build_excludes_stand_in(self):
        root = Path(__file__).resolve().parents[3]
        out = root / ".tools/chain2"
        out.mkdir(exist_ok=True, parents=True)
        normal = out / "regular.exe"
        subprocess.run(["go", "build", "-o", str(normal), "./cmd/healthbank"], check=True, cwd=root)
        binary = normal.read_bytes()
        fixture = (out / "synthetic-chain.exe").read_bytes()
        for marker in (b"nhi.chainFixture", b".tools/chain2/mode", b"synthetic.only.fixture"):
            self.assertIn(marker, fixture, marker.decode())
            self.assertNotIn(marker, binary, marker.decode())


if __name__ == "__main__":
    unittest.main()
