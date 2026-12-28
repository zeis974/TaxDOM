#!/usr/bin/env python3
"""
Scrape RITA "Réglementation" rates per SH code: OCTROIMER + FISCALITES per DOM, DROITS (customs
duties) + DMPRETORS (anti-dumping and retaliatory duties) per country.

Reads declarable codes (Type=1) from tools/data/rita/xml/chapter_*.xml, or a list of
codes, then queries RITA in batches of 10 codes x 5 territories and writes one JSON file per batch.

Usage:
    python tools/scrape_rita_rates.py --limit 1        # smoke test: first batch only
    python tools/scrape_rita_rates.py                  # full crawl (~7h)
    python tools/scrape_rita_rates.py --chapter 85     # single chapter
    python tools/scrape_rita_rates.py --codes list.txt --output DIR  # only these codes, one per line

Output: tools/data/rita/rates/batch_<first code>.json, or DIR with --codes so a partial list
never replaces a batch of the full crawl. Existing files are skipped, even those written by an
older parser (without customs duties): use --force or an empty directory to scrape them again.
"""

import argparse
import datetime
import io
import json
import re
import sys
import time
import xml.etree.ElementTree as ET
from pathlib import Path

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding="utf-8", errors="replace")

BASE_URL = "https://www.douane.gouv.fr/rita-encyclopedie/public/reglementation"
PROJECT_ROOT = Path(__file__).parent.parent
XML_DIR = PROJECT_ROOT / "tools" / "data" / "rita" / "xml"
OUTPUT_DIR = PROJECT_ROOT / "tools" / "data" / "rita" / "rates"

TERRITORIES = ["REUNI", "GUADE", "MARTI", "GUYAN", "MAYOT"]
BATCH_SIZE = 10  # RITA rejects more than 10 nomenclature criteria per search

SERIALIZE_RE = re.compile(r'name="serializeRecherche"[^>]*value="([^"]*)"')
ATTACH_RE = re.compile(r"\(([^)]{1,25})\)\s*$")
# "OCTROIMER-193145", but "DROITS1467308"
ROW_ID_RE = re.compile(r"^(OCTROIMER-|FISCALITES-|DROITS|DMPRETORS)(\d+)$")
RATE_RE = re.compile(r"^([\d.,]+)\s*%$")


def declarable_codes(chapter: int | None) -> list[str]:
    """Type=1 (declarable) codes from the downloaded chapter XML files."""
    files = (
        [XML_DIR / f"chapter_{chapter:02d}.xml"]
        if chapter
        else sorted(XML_DIR.glob("chapter_*.xml"))
    )
    codes = []
    for path in files:
        if not path.exists():
            raise SystemExit(f"Missing {path} — run python tools/download_rita.py first")
        for ligne in ET.parse(path).getroot().iter("ligne"):
            if (ligne.findtext("Type") or "").strip() == "1":
                code = (ligne.findtext("Code") or "").strip()
                if code:
                    codes.append(code)
    return codes


def listed_codes(path: Path) -> list[str]:
    """One 10-digit code per line, inner spaces allowed ("8517 13 00 00")."""
    lines = path.read_text(encoding="utf-8-sig").splitlines()
    codes = ["".join(line.split()) for line in lines if line.strip()]
    invalid = [code for code in codes if not re.fullmatch(r"\d{10}", code)]
    if invalid:
        raise SystemExit(f"{path}: not 10-digit codes: {', '.join(invalid[:5])}")
    if not codes:
        raise SystemExit(f"{path}: no code to scrape")
    return codes


def attach_prefix(attach: str | None) -> str | None:
    """Attach level as a nomenclature code prefix."""
    if attach is None:
        return None
    if attach.startswith("Chap "):
        return attach[5:].strip().zfill(2)
    digits = attach.replace(" ", "")
    if not digits.isdigit():
        # Fail the batch rather than guess: a prefix we misread would attach the
        # measure to the wrong codes, silently.
        raise ValueError(f"Unknown attach level {attach!r}")
    return digits


def text_of(node) -> str:
    return " ".join(node.get_all_text().split())


def parse_rows(html: str, crawled_at: str) -> list[dict]:
    from scrapling import Selector

    rows = []
    for tr in Selector(html).css("tr[id]"):
        row_id = ROW_ID_RE.match(tr.attrib["id"])
        tds = tr.css("td")
        if not row_id or len(tds) != 17:
            continue

        nomenclature = tds[2]
        code_spans = nomenclature.css("span.valeur")
        if not code_spans:
            continue

        # The nomenclature cell also carries the (much longer) legal notes text,
        # so read the code from its own span and the attach level from the label
        # that follows it — never from the whole cell.
        # RITA prints "(85)" / "(Chap 85)" only when the measure attaches ABOVE the
        # displayed code; no label means it attaches to that exact code.
        labels = [text_of(s) for s in nomenclature.css("span") if text_of(s).startswith("(")]
        label = ATTACH_RE.search(labels[0]) if labels else None
        if labels and not label:
            raise ValueError(f"Unknown attach label {labels[0]!r}")
        attach = label.group(1) if label else None
        display_code = "".join(text_of(code_spans[0]).split())

        raw_rate = text_of(tds[7])
        match = RATE_RE.match(raw_rate)

        domain, sid = row_id.group(1).rstrip("-"), row_id.group(2)
        rows.append(
            {
                "measureID": tr.attrib["id"],
                "domain": domain,
                "sid": sid,
                "measureType": text_of(tds[1]),
                # A measure attaches to a prefix (chapter, position, subheading), so the
                # code RITA displays is only the first queried code it matched — the
                # authoritative link to the nomenclature is attachPrefix.
                "displayCode": display_code,
                "attachLevel": attach,
                "attachPrefix": attach_prefix(attach) if attach else display_code,
                "cana": text_of(tds[3]).split(" ")[0] or None,
                "country": text_of(tds[4]) or None,
                "excludedCountries": text_of(tds[5]) or None,
                "rate": float(match.group(1).replace(",", ".")) if match else None,
                "rawRate": raw_rate,
                "renvoi": [t for a in tds[8].css("a") if (t := text_of(a))] or None,
                # Empty for customs duties, the same in every DOM
                "territory": text_of(tds[9]),
                "taxCode": text_of(tds[12]) or None,
                "legalBase": text_of(tds[14]) or None,
                "startDate": text_of(tds[15]) or None,
                "endDate": text_of(tds[16]) or None,
                "crawledAt": crawled_at,
            }
        )
    return rows


def checked_token(resp, step: str) -> str:
    """RITA carries the search state in a serialized Java object, refreshed on every step.

    A step that fails would leave the search short of a code or a territory, so the
    whole batch fails instead of being saved and skipped on later runs.
    """
    if resp.status != 200:
        raise RuntimeError(f"HTTP {resp.status} on {step}")
    match = SERIALIZE_RE.search(resp.body.decode("iso-8859-1"))
    if not match:
        raise RuntimeError(f"No search state returned by {step}")
    return match.group(1)


def fetch_batch(session, codes: list[str], date_critere: str) -> str:
    resp = session.get(
        f"{BASE_URL}/init.action",
        params={"dateCritere": date_critere, "nomenclatureCritere": codes[0]},
        stealthy_headers=True,
        timeout=90,
    )
    token = checked_token(resp, "init")

    for code in codes[1:]:
        resp = session.post(
            f"{BASE_URL}/ajaxAddNomenclature.action",
            data={"serializeRecherche": token, "nomenclatureCritere": code, "dateCritere": date_critere},
            timeout=90,
        )
        token = checked_token(resp, f"adding code {code}")

    for territory in TERRITORIES:
        resp = session.post(
            f"{BASE_URL}/ajaxAddTerritoire.action",
            data={"serializeRecherche": token, "territoireCritere": territory, "dateCritere": date_critere},
            timeout=90,
        )
        token = checked_token(resp, f"adding territory {territory}")

    resp = session.post(
        f"{BASE_URL}/ajaxSubmitForm.action",
        data={
            "serializeRecherche": token,
            "affichageCritere": "libelle",
            "fluxCritere": "I",
            "dateCritere": date_critere,
        },
        timeout=300,
    )
    if resp.status != 200:
        raise RuntimeError(f"HTTP {resp.status} on submit")
    return resp.body.decode("iso-8859-1")


def main() -> None:
    parser = argparse.ArgumentParser(description="Scrape RITA duty rates per DOM and country")
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--chapter", type=int, help="Restrict to a single chapter (1-99)")
    source.add_argument("--codes", type=Path, help="Only scrape the codes of this file, one per line")
    parser.add_argument("--output", type=Path, help="Directory of the batch files, required with --codes")
    parser.add_argument("--limit", type=int, help="Stop after N batches (smoke test)")
    parser.add_argument("--force", action="store_true", help="Re-scrape existing batch files")
    parser.add_argument("--delay", type=float, default=0.5, help="Pause between requests (s)")
    args = parser.parse_args()
    output_dir = args.output or OUTPUT_DIR
    if args.codes and output_dir.resolve() == OUTPUT_DIR.resolve():
        parser.error("--codes needs an --output directory other than the full crawl's")

    date_critere = datetime.date.today().strftime("%d/%m/%Y")
    crawled_at = datetime.date.today().isoformat()

    codes = listed_codes(args.codes) if args.codes else declarable_codes(args.chapter)
    output_dir.mkdir(parents=True, exist_ok=True)
    batches = [codes[i : i + BATCH_SIZE] for i in range(0, len(codes), BATCH_SIZE)]
    if args.limit:
        batches = batches[: args.limit]

    print(f"Output dir: {output_dir}")
    print(f"{len(codes)} codes -> {len(batches)} batches of {BATCH_SIZE}")
    print(f"dateCritere: {date_critere}\n")

    from scrapling.fetchers import FetcherSession

    total_rows = 0
    failed = []

    with FetcherSession(impersonate="chrome") as session:
        for index, batch in enumerate(batches, start=1):
            out_file = output_dir / f"batch_{batch[0]}.json"
            if out_file.exists() and not args.force:
                # An edited list can reuse a file name: skipping it would drop codes.
                if args.codes and json.loads(out_file.read_text(encoding="utf-8"))["codes"] != batch:
                    print(f"  [FAILED] {out_file.name} holds other codes, use --force")
                    failed.append((index, f"{out_file.name} holds other codes"))
                    continue
                print(f"  [skip] {out_file.name}")
                continue

            print(f"  [dl]   {out_file.name} ({batch[0]}..{batch[-1]}) ...", end=" ", flush=True)
            try:
                html = fetch_batch(session, batch, date_critere)
                rows = parse_rows(html, crawled_at)
                out_file.write_text(
                    json.dumps(
                        {"dateCritere": date_critere, "crawledAt": crawled_at, "codes": batch, "rows": rows},
                        ensure_ascii=False,
                    ),
                    encoding="utf-8",
                )
                total_rows += len(rows)
                print(f"OK ({len(rows)} rows)")
            except Exception as error:  # noqa: BLE001 — keep crawling, report at the end
                print(f"FAILED — {error}")
                failed.append((index, str(error)))
            time.sleep(args.delay)

    print(f"\nDone: {total_rows} rows, {len(failed)} batches failed")
    if failed:
        for index, error in failed:
            print(f"  batch {index:04d}: {error}")
        sys.exit(1)


if __name__ == "__main__":
    main()
