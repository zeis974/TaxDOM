#!/usr/bin/env python3
"""Builds the product index: everyday French product names, each linked to HS code prefixes.

No model is involved: a name gets its codes from the official nomenclature, from a public
category tree whose nodes are anchored to HS prefixes by hand, or from a hand-written
vocabulary. See tools/data/product_index/README.md for sources, licences and limits.

Usage: python3 tools/build_product_index.py
"""

import argparse
import collections
import csv
import gzip
import html
import json
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data" / "product_index"
SOURCES = DATA / "sources"
SEEDS = ROOT.parent / "apps" / "api" / "database" / "seeds"
OUTPUT = SEEDS / "product_index.jsonl.gz"

OPEN_FACTS = "https://raw.githubusercontent.com/openfoodfacts/openfoodfacts-server/main/taxonomies"
DOWNLOADS = {
    "food_categories.txt": f"{OPEN_FACTS}/food/categories.txt",
    "product_categories.txt": f"{OPEN_FACTS}/product/categories.txt",
    "beauty_categories.txt": f"{OPEN_FACTS}/beauty/categories.txt",
    "petfood_categories.txt": f"{OPEN_FACTS}/petfood/categories.txt",
    "uk_search_references.json": "https://www.trade-tariff.service.gov.uk/api/v2/search_references.json",
    "open_beauty_facts.csv.gz": "https://static.openbeautyfacts.org/data/en.openbeautyfacts.org.products.csv.gz",
    "open_products_facts.csv.gz": "https://static.openproductsfacts.org/data/en.openproductsfacts.org.products.csv.gz",
    "cn2026.rdf": (
        "https://op.europa.eu/o/opportal-service/euvoc-download-handler?cellarURI=http%3A%2F%2F"
        "publications.europa.eu%2Fresource%2Fcellar%2F79c210b8-c4a3-11f0-8da2-01aa75ed71a1"
        ".0001.02%2FDOC_1&fileName=ESTAT-CN2026.rdf"
    ),
}

# Most reliable first: when two sources give the same name, the first one keeps it.
SOURCES_BY_PRIORITY = ["vocabulary", "category", "wikidata", "reference", "official", "product"]

# More headings than this and the name is too vague to help anyone choose
MAX_CODES = 5
MAX_NAME_LENGTH = 200
# Real products kept for one set of codes: beyond, they repeat each other
MAX_PRODUCTS_PER_CODES = 60
MAX_WORD_HEADINGS = 15
WIKIDATA_BATCH = 50
USER_AGENT = "product-index-builder/1.0"
# Alcohol and tobacco bear excise duties that the application does not compute
EXCLUDED_CODES = ("2203", "2204", "2205", "2206", "2207", "2208", "24")

COOKED = re.compile(
    r"\b(cuit|grille|roti|poele|frit|braise|bouilli|saute)e?\b|\bsoupe\b"
)
FRESH_CHAPTERS = ("02", "03", "07", "08", "10")

# "couteaux (autres que ceux du n° 8208)" must not answer a search for what 8208 holds
EXCLUSION = re.compile(
    r"\b(à l['’] ?excl|à l['’] ?exception|autres? qu|n['’]incorporant pas|non compris"
    r"|non dénommé|non repris|sauf|excl\.)",
    re.IGNORECASE,
)


def normalize(name):
    """Accents, case, punctuation and plurals removed: two names equal here are the same product."""
    text = unicodedata.normalize("NFD", name.replace("œ", "oe").replace("Œ", "oe").lower())
    text = "".join(c for c in text if not unicodedata.combining(c))
    words = re.findall(r"[a-z0-9]+", text)
    return " ".join(re.sub(r"(?<=[a-z]{3})[sx]$", "", w) for w in words)


def read_seed(table):
    with gzip.open(SEEDS / "reference" / f"{table}.jsonl.gz", "rt", encoding="utf8") as lines:
        return [json.loads(line) for line in lines]


class Nomenclature:
    def __init__(self):
        self.lines = {row["code"]: row for row in read_seed("customs_nomenclatures")}
        self.declarable = sorted(c for c, row in self.lines.items() if row["type"] == 1)

    def prefix(self, code):
        """Shortens a prefix until it names a line of the nomenclature, None below a heading."""
        while len(code) >= 4:
            if code.ljust(10, "0") in self.lines:
                return code
            code = code[:-1] if len(code) % 2 else code[:-2]
        return None


# --- Category trees -----------------------------------------------------------------------------


def category_key(name):
    return name.replace("\\,", ",").lower().replace("-", " ").strip()


def read_taxonomy(path):
    """Open*Facts taxonomy: blocks of "< en: Parent", "fr: Name, Synonym" and "property:en: value"."""
    nodes, by_name = {}, {}
    for block in path.read_text(encoding="utf8").split("\n\n"):
        parents, names, hs_code, item = [], {}, None, None
        for line in block.split("\n"):
            if line.startswith(("#", "stopwords", "synonyms")):
                continue
            if match := re.match(r"<\s*([a-z]{2}):\s*(.+)$", line):
                parents.append((match[1], match[2]))
            elif match := re.match(r"([a-z]{2}(?:_[a-z]+)?):\s*(.+)$", line):
                synonyms = [s.replace("\\,", ",").strip() for s in re.split(r"(?<!\\),", match[2])]
                names[match[1]] = [s for s in synonyms if s]
            elif match := re.match(r"wco_hs_(?:code|heading):en:\s*([\d.]+)", line):
                hs_code = max(hs_code or "", match[1].replace(".", ""), key=len)
            elif match := re.match(r"wikidata:en:\s*(Q\d+)", line):
                item = match[1]
        names = {lang: synonyms for lang, synonyms in names.items() if synonyms}
        if not names:
            continue
        lang = next(iter(names))
        key = f"{lang}:{names[lang][0]}"
        nodes[key] = {"parents": parents, "names": names, "hs_code": hs_code, "item": item}
        for lang, synonyms in names.items():
            for name in synonyms:
                by_name.setdefault((lang, category_key(name)), key)
    for key, node in nodes.items():
        parents = (by_name.get((lang, category_key(name))) for lang, name in node["parents"])
        node["parents"] = [p for p in dict.fromkeys(parents) if p and p != key]
    return nodes, by_name


def read_anchors(path, by_name):
    anchors = {}
    for number, line in enumerate(path.read_text(encoding="utf8").split("\n"), 1):
        if not line.strip() or line.startswith("#"):
            continue
        codes, names = line.split(":", 1)
        is_strong = codes.startswith("!")
        codes = codes.lstrip("!")
        for name in (n.strip() for n in names.split("|")):
            match = re.match(r"([a-z]{2}):(.+)$", name)
            lang, label = match.groups() if match else ("en", name)
            key = by_name.get((lang, category_key(label)))
            if key is None:
                print(f"  {path.name}:{number} unknown category: {name}")
            elif key in anchors and anchors[key][0] != codes:
                print(f"  {path.name}:{number} anchored twice: {name}")
            else:
                anchors[key] = (codes, is_strong)
    return anchors


def resolve_category(key, nodes, anchors):
    """Codes of the nearest anchors above a category, None when there is none or they exclude it."""

    def nearest(start):
        found, seen, queue = set(), {start}, [start]
        while queue:
            current = queue.pop()
            if current in anchors:
                found.add(current)
                continue
            for parent in nodes[current]["parents"]:
                if parent not in seen:
                    seen.add(parent)
                    queue.append(parent)
        return found

    def ancestors(start):
        seen, queue = set(), [start]
        while queue:
            for parent in nodes[queue.pop()]["parents"]:
                if parent not in seen:
                    seen.add(parent)
                    queue.append(parent)
        return seen

    found = nearest(key)
    # An anchor above another one only says the same thing less precisely
    found -= {a for a in found if any(a in ancestors(b) for b in found if b != a)}
    if any(anchors[a] == ("-", True) for a in found):
        return None
    chosen = [anchors[a][0] for a in found if anchors[a][0] != "-"]
    strong = [anchors[a][0] for a in found if anchors[a][1]]
    codes = sorted({code for group in strong or chosen for code in group.split(",")})
    return codes or None


def category_entries(name):
    nodes, by_name = read_taxonomy(SOURCES / f"{name}_categories.txt")
    anchors = {k: (n["hs_code"], False) for k, n in nodes.items() if n["hs_code"]}
    anchors.update(read_anchors(DATA / f"anchors_{name}.txt", by_name))
    codes_by_category = {key: resolve_category(key, nodes, anchors) for key in nodes}
    entries = [
        (french, codes)
        for key, codes in codes_by_category.items()
        if codes
        for french in nodes[key]["names"].get("fr", [])
    ]
    items = {n["item"]: codes_by_category[k] for k, n in nodes.items() if n["item"]}
    return entries, items, codes_by_category, by_name


# --- Official nomenclature ----------------------------------------------------------------------


def drop_exclusions(text):
    """Cuts each clause that says what a line does not hold, up to the end of its parenthesis."""
    while match := EXCLUSION.search(text):
        start = match.start()
        opening = re.search(r"[(\[]\s*$", text[:start])
        depth, end = 0, start
        while end < len(text) and not (depth == 0 and text[end] in ";)]"):
            depth += {"(": 1, "[": 1, ")": -1, "]": -1}.get(text[end], 0)
            end += 1
        if opening and text[end : end + 1] in (")", "]"):
            start, end = opening.start(), end + 1
        text = f"{text[:start]} {text[end:]}"
    return text


def clean_official(text):
    """RITA encodes exponents, "n°" and code references as "cm$3", "n$o$s", "|8711|"."""
    text = html.unescape(html.unescape(text))
    text = re.sub(r"n[$!]o[$!]s", "nos", text)
    text = re.sub(r"n[$!]o[$!]?", "n°", text.replace("!x!", "×"))
    text = text.replace("$2", "²").replace("$3", "³").replace("|", " ")
    text = re.sub(r"\s+", " ", drop_exclusions(text)).strip(" ,;:-")
    return text


def official_entries(nomenclature):
    """Self-explanatory texts of the Combined Nomenclature, then RITA's own wording below them."""
    notes = {}
    code = None
    with open(SOURCES / "cn2026.rdf", encoding="utf8") as lines:
        for line in lines:
            if match := re.search(r'rdf:about="[^"]*/cn2026/(?:(\d{10})80)?', line):
                # Other suffixes are groupings, whose code is that of their first line only
                code = match[1]
            elif code and (match := re.search(r'<scopeNote[^>]*xml:lang="fr">([^<]+)<', line)):
                notes[code] = clean_official(match[1])
    entries = [(note, [code_prefix(code)]) for code, note in notes.items()]

    for code, row in nomenclature.lines.items():
        own = clean_official(row["description"])
        parent = nomenclature.lines.get(row["parent_code"])
        # "autres" and "de laine" say nothing alone: they are read after the text they detail
        is_fragment = re.match(r"(autres?|aut\.|d[eu]s?|d'|en|à|au|pour|non|avec|sans)\b", own, re.I)
        if parent is None or re.fullmatch(r"(autres?|-|)", own, re.I):
            continue
        if is_fragment or own[:1].islower():
            context = notes.get(row["parent_code"]) or clean_official(parent["description"])
            if re.match(r"autres?\b", context, re.I):
                continue
            own = f"{context}, {own}"
        entries.append((own, [code_prefix(code)]))
    return entries


def code_prefix(code):
    """"8712003000" -> "87120030": codes are padded with pairs of zeros below their own level."""
    stripped = re.sub(r"(00)+$", "", code)
    return stripped if len(stripped) >= 4 else code[:4]


# --- Other sources ------------------------------------------------------------------------------


def vocabulary_entries():
    entries = []
    for line in (DATA / "vocabulary.txt").read_text(encoding="utf8").splitlines():
        if line and not line.startswith("#"):
            codes, names = line.split(":", 1)
            entries += [(name.strip(), codes.split(",")) for name in names.split("|")]
    return entries


def reference_entries():
    """Search references of the UK tariff: the English names that foreign shops use."""
    references = json.loads((SOURCES / "uk_search_references.json").read_text(encoding="utf8"))
    entries = []
    for reference in references["data"]:
        attributes = reference["attributes"]
        if attributes["referenced_class"] != "Chapter":
            # Below 6 digits the UK tariff no longer follows the EU one
            code = attributes["goods_nomenclature_item_id"][:6].ljust(10, "0")
            entries.append((attributes["title"], [code_prefix(code)]))
    return entries


def fetch_politely(url):
    """Waits as long as the server asks when it limits the rate."""
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    while True:
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                return response.read()
        except urllib.error.HTTPError as error:
            if error.code != 429:
                raise
            time.sleep(int(error.headers.get("Retry-After") or 60))



def wikidata_names(items):
    """French label and aliases of each Wikidata item, each downloaded once."""
    path = SOURCES / "wikidata_fr.json"
    names = json.loads(path.read_text(encoding="utf8")) if path.exists() else {}
    items = [item for item in items if item not in names]
    if not items:
        return names
    for start in range(0, len(items), WIKIDATA_BATCH):
        query = urllib.parse.urlencode(
            {
                "action": "wbgetentities",
                "ids": "|".join(items[start : start + WIKIDATA_BATCH]),
                "props": "labels|aliases",
                "languages": "fr",
                "format": "json",
            }
        )
        url = f"https://www.wikidata.org/w/api.php?{query}"
        entities = json.loads(fetch_politely(url))["entities"]
        # An item without a French name is cached too, so that it is not asked for again
        names |= {item: [] for item in items[start : start + WIKIDATA_BATCH]}
        for item, entity in entities.items():
            texts = [*entity.get("labels", {}).values(), *entity.get("aliases", {}).get("fr", [])]
            if texts:
                names[item] = [text["value"] for text in texts]
        time.sleep(2)
    partial = path.with_name(f"{path.name}.part")
    partial.write_text(json.dumps(names, ensure_ascii=False), encoding="utf8")
    partial.replace(path)
    return names


def products_sold_in_france(filename):
    csv.field_size_limit(10**9)
    products = []
    with gzip.open(SOURCES / filename, "rt", encoding="utf8", newline="") as file:
        for row in csv.DictReader(file, delimiter="\t", quoting=csv.QUOTE_NONE):
            name, tags = row.get("product_name"), row.get("categories_tags")
            if name and tags and "france" in (row.get("countries_tags") or ""):
                products.append((name, tags))
    return products


def coded_by_category(products, codes_by_category, by_name):
    """Gives each product the codes of its most precise category."""
    entries = []
    for name, tags in products:
        for tag in reversed(tags.split(",")):
            lang, _, label = tag.partition(":")
            codes = codes_by_category.get(by_name.get((lang, category_key(label))))
            if codes:
                entries.append((name, codes))
                break
    return entries


# "Lave-vaisselle - DV301044J"
MODEL_REFERENCE = re.compile(r"\s+[-–]\s+(?=\S*\d)[\w./+ -]+$")


def meaningful_words(name):
    return {word for word in normalize(name).split() if len(word) >= 4 and word.isalpha()}


def self_describing(products, known):
    """Keeps the products whose name says what they are: "Shampoing Karité", not "De la crotte"."""
    headings_by_word = collections.defaultdict(set)
    for name, codes in known:
        for word in meaningful_words(name):
            headings_by_word[word] |= {code[:4] for code in codes}
    kept, count = [], collections.Counter()
    for name, codes in products:
        name = MODEL_REFERENCE.sub("", name)
        headings = {code[:4] for code in codes}
        # A word found under many headings ("noir", "enfant") describes none of them
        described = any(
            headings & headings_by_word[word] and len(headings_by_word[word]) <= MAX_WORD_HEADINGS
            for word in meaningful_words(name)
        )
        if described and headings != {"4901"} and count[tuple(codes)] < MAX_PRODUCTS_PER_CODES:
            count[tuple(codes)] += 1
            kept.append((name, codes))
    return kept


# --- Assembly -----------------------------------------------------------------------------------


def download_missing():
    SOURCES.mkdir(parents=True, exist_ok=True)
    for name, url in DOWNLOADS.items():
        if not (SOURCES / name).exists():
            print(f"Downloading {name}")
            # Renamed once complete: a file cut short would pass for a downloaded one
            partial = SOURCES / f"{name}.part"
            urllib.request.urlretrieve(url, partial)
            partial.replace(SOURCES / name)


def build():
    nomenclature = Nomenclature()
    collected = {source: [] for source in SOURCES_BY_PRIORITY}
    trees, codes_by_item = {}, {}
    for tree in ("product", "food", "beauty", "petfood"):
        entries, items, *lookup = category_entries(tree)
        trees[tree] = lookup
        codes_by_item |= {item: codes for item, codes in items.items() if codes}
        collected["category"] += entries
    collected["vocabulary"] = vocabulary_entries()
    collected["wikidata"] = [
        (name, codes_by_item[item])
        for item, names in wikidata_names(list(codes_by_item)).items()
        if item in codes_by_item
        for name in names
    ]
    collected["reference"] = reference_entries()
    collected["official"] = official_entries(nomenclature)
    collected["product"] = self_describing(
        [
            *coded_by_category(
                products_sold_in_france("open_beauty_facts.csv.gz"), *trees["beauty"]
            ),
            *coded_by_category(
                products_sold_in_france("open_products_facts.csv.gz"), *trees["product"]
            ),
        ],
        [*collected["vocabulary"], *collected["category"]],
    )

    index, dropped = {}, collections.Counter()
    for source in SOURCES_BY_PRIORITY:
        named = {}
        for name, codes in collected[source]:
            name = re.sub(r"\s+", " ", html.unescape(name)).strip()
            key = normalize(name)
            valid = {p for p in map(nomenclature.prefix, codes) if p}
            if source != "official" and COOKED.search(key):
                # Cooked food leaves the chapters of fresh products, which its category inherits
                valid = {code for code in valid if not code.startswith(FRESH_CHAPTERS)}
            if any(code.startswith(EXCLUDED_CODES) for code in valid):
                dropped["alcohol and tobacco"] += 1
                continue
            is_fragment = re.match(r"(de|du|des|d['’]|en|à|pour|avec)\b", name, re.IGNORECASE)
            is_readable = len(key) >= 3 and re.search("[a-z]{2}", key)
            if is_fragment or not is_readable or len(name) > MAX_NAME_LENGTH:
                dropped["unusable name"] += 1
            elif not valid:
                dropped["unknown code"] += 1
            elif key in index:
                dropped["known from a better source"] += 1
            else:
                entry = named.setdefault(key, {"name": name, "codes": set(), "source": source})
                entry["codes"] |= valid
        for key, entry in named.items():
            codes = entry["codes"]
            # 8517 adds nothing next to 851713
            codes = {c for c in codes if not any(o != c and o.startswith(c) for o in codes)}
            if len(codes) > MAX_CODES:
                dropped["too vague"] += 1
                continue
            index[key] = {**entry, "codes": sorted(codes)}
    return list(index.values()), dropped


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    args = parser.parse_args()

    download_missing()
    entries, dropped = build()
    lines = "\n".join(json.dumps(e, ensure_ascii=False, separators=(",", ":")) for e in entries)
    # mtime=0 keeps the file identical when its content is
    args.output.write_bytes(gzip.compress(lines.encode(), mtime=0))

    print(f"{len(entries)} products in {args.output}")
    for source, count in collections.Counter(e["source"] for e in entries).most_common():
        print(f"  {source}: {count}")
    print("Left out:", dict(dropped))


if __name__ == "__main__":
    main()
