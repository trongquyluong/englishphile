"""Build the public vocabulary files from local copies of the licensed datasets."""

import argparse
import hashlib
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LEVELS = {"B1", "B2", "C1", "C2"}
TARGET_SIZE = 10_300
CUE_DATASETS = {
    "english-collocations": ("collocation", "collocation", "group"),
    "english-phrasal-verbs": ("phrasal", "phrasal_verb", ""),
    "english-idioms": ("expression", "idiom", "topic"),
    "english-vocabulary-by-topic": ("word", "word", "topic"),
}
PARTICLES = {
    "about", "ahead", "along", "around", "aside", "away", "back", "by", "down", "forward", "in",
    "off", "on", "out", "over", "through", "together", "under", "up",
}
TOPICS = {
    5: "Động vật", 8: "Cơ thể", 9: "Nhận thức", 10: "Giao tiếp", 12: "Cảm xúc",
    13: "Thực phẩm", 14: "Xã hội", 15: "Địa điểm", 16: "Động lực", 17: "Thiên nhiên",
    20: "Thực vật", 21: "Sở hữu", 22: "Quá trình", 26: "Trạng thái", 27: "Chất liệu",
    28: "Thời gian", 31: "Giao tiếp", 32: "Thi đấu", 33: "Tiêu dùng", 37: "Cảm xúc",
    38: "Di chuyển", 39: "Sở hữu", 40: "Xã hội",
}
POS = {"noun": "danh từ", "verb": "động từ", "adj": "tính từ", "adv": "trạng từ"}
TERM = re.compile(r"[a-z]+(?:[-' ][a-z]+)*", re.IGNORECASE)
UNSUITABLE = re.compile(
    r"\b(?:vulgar|obscene|derogatory|racial slur|ethnic slur|offensive term|"
    r"sexual intercourse|pornograph\w*|profanity|perversion|epithet|fuck\w*|shit\w*|"
    r"cunt\w*|bitch\w*|faggot\w*|nigger\w*|motherfucker\w*|blowjob\w*|"
    r"dildo\w*|bestiality|scrotum|fellatio|cunnilingus|orgasm\w*|ejaculat\w*|"
    r"masturbat\w*|anus|vagina\w*|penis\w*|genital\w*|rectum|whore\w*|slut\w*|"
    r"retard(?:ed|s)?|dyke|tranny|spic|chink)\b", re.IGNORECASE
)


def clean(value):
    return " ".join(value.strip().replace("’", "'").split())


def item(source, term, meaning, kind, level=None, topic="", example=""):
    fingerprint = hashlib.sha256(term.encode()).hexdigest()[:10]
    slug = re.sub(r"[^a-z0-9]+", "-", term).strip("-")[:45].rstrip("-")
    row = {
        "id": f"lex-{source}-{slug}-{fingerprint}", "term": term, "meaning": meaning,
        "kind": kind, "level": level, "topic": topic, "source": source,
    }
    if example and len(example) <= 360:
        row["example"] = example
    return row


def cue_entries(directory, used):
    for name, (kind, term_key, topic_key) in CUE_DATASETS.items():
        dataset = json.loads((directory / f"{name}.json").read_text(encoding="utf-8"))
        if dataset["license"] != "CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)":
            raise ValueError(f"Unexpected license: {name}")
        for row in dataset["data"]:
            term = clean(row[term_key]).lower()
            meaning = clean(row["meaning"])
            example = clean(row["example"])
            if (
                row["level"] not in LEVELS or term in used or len(term) > 70
                or not TERM.fullmatch(term) or (kind == "word" and " " in term)
                or not meaning or len(meaning) > 300 or UNSUITABLE.search(f"{term} {meaning} {example}")
            ):
                continue
            used.add(term)
            yield item("englishcue", term, meaning, kind, row["level"], clean(row.get(topic_key, "")), example)


def wordnet_entries(directory, used):
    candidates = {}
    for pos, pos_label in POS.items():
        synsets = {}
        for line in (directory / f"data.{pos}").read_text(encoding="ascii").splitlines():
            if not line or not line[0].isdigit():
                continue
            raw_data, raw_gloss = line.split(" | ", 1)
            fields = raw_data.split()
            count = int(fields[3], 16)
            lemmas = {re.sub(r"\([a-z]+\)$", "", word) for word in fields[4:4 + count * 2:2]}
            gloss = clean(raw_gloss.split('; "', 1)[0])
            if 8 <= len(gloss) <= 250 and not UNSUITABLE.search(gloss):
                synsets[fields[0]] = (lemmas, gloss, TOPICS.get(int(fields[1]), pos_label))

        for line in (directory / f"index.{pos}").read_text(encoding="ascii").splitlines():
            if not line or line[0].isspace():
                continue
            fields = line.split()
            lemma = fields[0]
            term = lemma.replace("_", " ")
            if term in used or len(term) > 70 or not TERM.fullmatch(term) or UNSUITABLE.search(term):
                continue
            kind = "word"
            if " " in term:
                words = term.split()
                if pos != "verb" or len(words) != 2 or words[1] not in PARTICLES:
                    continue
                kind = "phrasal"
            tagged_count = int(fields[5 + int(fields[3])])
            if not tagged_count and kind == "phrasal":
                continue
            for offset in fields[6 + int(fields[3]):]:
                synset = synsets.get(offset)
                if synset is None or lemma not in synset[0]:
                    continue
                score = (tagged_count, int(fields[2]))
                prior = candidates.get(term)
                if prior is None or score > prior[0]:
                    candidates[term] = (score, item("wordnet", term, synset[1], kind, topic=synset[2]))
                break
    return [row for _, row in sorted(candidates.values(), key=lambda value: (-value[0][0], -value[0][1], value[1]["term"]))]


def write_rows(path, rows, attribution):
    sorted_rows = sorted(rows, key=lambda row: row["term"])
    lines = [json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in sorted_rows]
    header = json.dumps(attribution, ensure_ascii=False, separators=(",", ":"))
    payload = '{"attribution":' + header + ',\n"items":[\n' + ",\n".join(lines) + "\n]}\n"
    path.write_text(payload, encoding="utf-8", newline="\n")


def read_decks():
    curated = [
        row
        for name in ("content", "expansion")
        for row in json.loads((ROOT / f"src/lib/vocabulary/{name}.json").read_text(encoding="utf-8"))
    ]
    lexico = json.loads((ROOT / "src/lib/vocabulary/lexico.json").read_text(encoding="utf-8"))
    lexico_ids = {row["id"] for row in lexico}
    return curated, lexico, lexico_ids


def write_counts(curated, lexico, levelled, reference):
    supplementary = [
        row
        for name in (
            "idioms-hsg-thpt", "phrasal-verbs-glossary",
            "destination-b1", "destination-b2", "destination-c1c2",
        )
        for row in json.loads((ROOT / f"src/lib/vocabulary/{name}.json").read_text(encoding="utf-8"))
    ]
    lexico_ids = {row["id"] for row in lexico}
    active_curated = [*lexico, *(row for row in [*curated, *supplementary] if row["id"] not in lexico_ids)]
    all_rows = [*active_curated, *levelled, *reference]
    if len({row["id"] for row in all_rows}) != len(all_rows):
        raise ValueError("Duplicate vocabulary IDs in active decks")
    levelled_counts = Counter((row["level"], row["kind"]) for row in levelled)
    counts = {
        level: {kind: levelled_counts[level, kind] for kind, _, _ in CUE_DATASETS.values()}
        for level in sorted(LEVELS)
    }
    for filename, payload in [
        ("levelled-counts.json", counts),
        ("inventory.json", {"total": len(all_rows)}),
    ]:
        (ROOT / "src/lib/vocabulary" / filename).write_text(
            json.dumps(payload, indent=2) + "\n", encoding="utf-8", newline="\n",
        )
    print(f"{len(active_curated)} Englishphile + {len(levelled)} EnglishCue + {len(reference)} WordNet")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("englishcue", type=Path, nargs="?")
    parser.add_argument("wordnet_dict", type=Path, nargs="?")
    parser.add_argument("--refresh", action="store_true", help="Apply curated ID overrides to the existing banks and regenerate counts.")
    args = parser.parse_args()
    curated, lexico, lexico_ids = read_decks()
    out = ROOT / "public/vocabulary"
    if args.refresh:
        if args.englishcue or args.wordnet_dict:
            parser.error("--refresh uses the existing banks without dataset paths")
        banks = []
        for name in ("levelled", "reference"):
            path = out / f"{name}-v2.json"
            bank = json.loads(path.read_text(encoding="utf-8"))
            rows = [row for row in bank["items"] if row["id"] not in lexico_ids]
            banks.append(rows)
            write_rows(path, rows, bank["attribution"])
        write_counts(curated, lexico, *banks)
        return
    if not args.englishcue or not args.wordnet_dict:
        parser.error("provide both dataset paths or use --refresh")

    used = {clean(row["term"]).lower() for row in curated}
    if len(used) != len(curated):
        raise ValueError("Duplicate terms in the Englishphile decks")
    levelled = list(cue_entries(args.englishcue, used))
    wordnet = wordnet_entries(args.wordnet_dict, used)
    available = TARGET_SIZE - len(used)
    verbs = [row for row in wordnet if row["kind"] == "phrasal"][:200]
    words = [row for row in wordnet if row["kind"] == "word"][:available - len(verbs)]
    reference = [*verbs, *words]
    if len(reference) != available:
        raise ValueError("Reference bank below target size")

    levelled = [row for row in levelled if row["id"] not in lexico_ids]
    reference = [row for row in reference if row["id"] not in lexico_ids]
    out.mkdir(parents=True, exist_ok=True)
    write_rows(out / "levelled-v2.json", levelled, {
        "source": "EnglishCue (2026)",
        "datasets": [f"https://englishcue.app/datasets/{dataset}" for dataset in CUE_DATASETS],
        "license": "https://creativecommons.org/licenses/by/4.0/",
        "adaptation": "Selection, deduplication, single-sense display and formatting by Englishphile",
    })
    write_rows(out / "reference-v2.json", reference, {
        "source": "Princeton WordNet 3.1",
        "url": "https://wordnet.princeton.edu/",
        "license": (out / "wordnet-license.txt").read_text(encoding="utf-8"),
    })
    write_counts(curated, lexico, levelled, reference)


if __name__ == "__main__":
    main()
