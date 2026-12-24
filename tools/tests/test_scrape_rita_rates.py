#!/usr/bin/env python3
"""Parser check against a real (trimmed) RITA result page: python tools/tests/test_scrape_rita_rates.py"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from scrape_rita_rates import attach_prefix, parse_rows

FIXTURE = Path(__file__).parent / "fixture_rates.html"


def main() -> None:
    rows = {r["measureID"]: r for r in parse_rows(FIXTURE.read_text("iso-8859-1"), "2026-09-01")}
    assert len(rows) == 6, rows.keys()

    om = rows["OCTROIMER-193145"]
    assert om["measureType"] == "OEA"
    assert om["rate"] == 25.5
    assert om["cana"] == "Z002"
    assert om["territory"] == "REUNI"
    assert om["displayCode"] == "2202100000"
    # no "(...)" label -> the measure attaches to the displayed code itself
    assert om["attachPrefix"] == "2202100000"
    # the nomenclature cell also holds the legal notes; they must not leak into the code
    assert om["legalBase"] == "DELIB RE0002.09"

    tva = rows["FISCALITES-256938"]
    assert tva["measureType"] == "TVA"
    assert tva["rate"] == 8.5
    assert tva["taxCode"] == "A445"
    assert tva["cana"] == "V168"

    napp = rows["FISCALITES-243411"]
    assert napp["rate"] is None
    assert napp["rawRate"] == "NAPPL"
    assert napp["attachPrefix"] == "2203"

    # Customs duties: no territory, but a country or group of countries
    duty = rows["DROITS1467308"]
    assert (duty["domain"], duty["measureType"], duty["rate"]) == ("DROITS", "103", 12.0)
    assert (duty["country"], duty["territory"], duty["attachPrefix"]) == ("1011", "", "6109")

    preference = rows["DROITS3755699"]
    assert (preference["country"], preference["excludedCountries"]) == ("2005", "KH")

    # Anti-dumping duties sit in a section of their own
    dumping = rows["DMPRETORS4233775"]
    assert (dumping["domain"], dumping["measureType"], dumping["rate"]) == ("DMPRETORS", "552", 79.0)
    assert (dumping["country"], dumping["attachPrefix"]) == ("CN", "6911100090")

    assert attach_prefix("Chap 85") == "85"
    assert attach_prefix("Chap 1") == "01"
    assert attach_prefix("8501 10 10") == "85011010"

    try:
        attach_prefix("UE")
    except ValueError:
        pass
    else:
        raise AssertionError("an unreadable attach level must fail loudly")

    print("ok")


if __name__ == "__main__":
    main()
