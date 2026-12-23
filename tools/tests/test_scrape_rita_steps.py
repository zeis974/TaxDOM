#!/usr/bin/env python3
"""A failed RITA step must fail the batch: python tools/tests/test_scrape_rita_steps.py"""

import sys
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).parent.parent))

from scrape_rita_rates import fetch_batch

TOKEN = b'<input name="serializeRecherche" type="hidden" value="abc"/>'


class Session:
    def __init__(self, failing: str, status: int, body: bytes):
        self.failing, self.response = failing, SimpleNamespace(status=status, body=body)

    def get(self, url, **kwargs):
        return self.post(url, **kwargs)

    def post(self, url, **kwargs):
        if url.endswith(self.failing):
            return self.response
        return SimpleNamespace(status=200, body=TOKEN)


def main() -> None:
    for step in ("init.action", "ajaxAddNomenclature.action", "ajaxAddTerritoire.action"):
        for status, body in ((500, TOKEN), (200, b"<html>error</html>")):
            try:
                fetch_batch(Session(step, status, body), ["8517130000", "8517140000"], "01/01/2026")
            except RuntimeError:
                continue
            raise AssertionError(f"{step} {status} must fail the batch")
    print("ok")


if __name__ == "__main__":
    main()
