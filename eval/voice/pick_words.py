#!/usr/bin/env python3
"""Chooses which clips of the Multilingual Spoken Words Corpus to train and test on. Standard library only.

words.json lists frequent words by the sound they start with (`onset`) or end with (`ending`). Up to 110 people are
taken per word, one clip each, so no voice dominates.

Usage:  python3 pick_words.py OUT_DIR     writes OUT_DIR/en_pick.json and OUT_DIR/es_pick.json for fetchWords.ts:
        "<word>_<clip id>": [word, speaker, corpus split, gender, onset class, ending class]
"""
import codecs
import csv
import json
import os
import random
import sys
import tarfile
import urllib.request

INDEX = "https://huggingface.co/datasets/MLCommons/ml_spoken_words/resolve/main/data/splits/{lang}/splits.tar.gz"
PEOPLE_PER_WORD = 110
SEED = 7


def read_index(lang: str, wanted: set[str]) -> dict[str, dict[str, tuple[str, str, str]]]:
    """word -> speaker -> (clip, split, gender). English skips the train split: the other two hold enough people."""
    rows: dict[str, dict[str, tuple[str, str, str]]] = {}
    request = urllib.request.Request(INDEX.format(lang=lang), headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(request, timeout=60) as reply, tarfile.open(fileobj=reply, mode="r|gz") as archive:
        for member in archive:
            if not member.name.endswith(".csv"):
                continue
            split = os.path.basename(member.name)[:-4]
            if lang == "en" and split == "train":
                continue
            for r in csv.DictReader(codecs.getreader("utf8")(archive.extractfile(member))):
                if r["VALID"] == "True" and r["WORD"] in wanted:
                    clip = r["LINK"].split("/")[-1][: -len(".opus")]
                    rows.setdefault(r["WORD"], {}).setdefault(r["SPEAKER"][:10], (clip, split, r["GENDER"][:1]))
    return rows


def choose(rows: dict, onset: dict[str, str], ending: dict[str, str]) -> dict[str, list]:
    rng = random.Random(SEED)
    pick = {}
    for word, people in rows.items():
        ordered = sorted(people.items())
        # Dev and test shards first: they are few and small.
        small = [p for p in ordered if p[1][1] != "train"]
        large = [p for p in ordered if p[1][1] == "train"]
        rng.shuffle(small)
        rng.shuffle(large)
        for speaker, (clip, split, gender) in (small + large)[:PEOPLE_PER_WORD]:
            pick[f"{word}_{clip}"] = [word, speaker, split, gender, onset.get(word), ending.get(word)]
    return pick


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    out_dir = sys.argv[1]
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "words.json"), encoding="utf8") as f:
        lists = json.load(f)
    for lang, heads in lists.items():
        onset, ending = ({w: c for c, words in heads.get(h, {}).items() for w in words.split()} for h in ("onset", "ending"))
        pick = choose(read_index(lang, {*onset, *ending}), onset, ending)
        with open(f"{out_dir}/{lang}_pick.json", "w", encoding="utf8") as f:
            json.dump(pick, f)
        print(f"{lang}: {len(pick)} clips, {len({p[1] for p in pick.values()})} speakers")


if __name__ == "__main__":
    main()
