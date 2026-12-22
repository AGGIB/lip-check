#!/usr/bin/env python3
"""Adds training clips from the large `train` part of the Multilingual Spoken Words Corpus. Standard library only.

pick_words.py takes a fixed list of words and people for the exams; this script takes many more words for training, sorted
by the sound they start or end with (sounds.py). The corpus archives are in alphabetical order, so only the parts holding
the sounds we need are used: 29 of 104.

Usage:  python3 pick_more.py OUT_DIR [INDEX_DIR]     writes OUT_DIR/{en,es}_more.json, same fields as {en,es}_pick.json
        INDEX_DIR may hold en-splits.tar.gz and es-splits.tar.gz, downloaded beforehand; otherwise they are streamed.
"""
import codecs
import csv
import json
import os
import random
import sys
import tarfile
import urllib.request
from collections import Counter, defaultdict

from pick_words import INDEX, SEED
from sounds import english_start, spanish_end, spanish_start

#: Words of the drills and the real words they turn into: as many people as there are.
DRILL_WORDS = frozenset("""well west wine wheel while very vet vest vine veil think three thank thick thin
 vile veal wet bet best bail whale berry sink sank sick sin free fin tree tank tick tin
 vino vamos vaca verde vida hola hora hotel hombre hoy amigo gato niño bueno hijo amiga gata niña buena hija""".split())
DRILL_PEOPLE = 1500
#: People per word. Rare sounds take everybody; common ones take many words with few people each.
PEOPLE = {
    "en": {"V": 700, "TH": 1200, "W": 180, "B": 70, "F": 80, "S": 45, "T": 55, "HX": 60, "VOW": 40, "OTHER": 22},
    "es": {"B": 400, "VOW": 60, "HX": 700, "S": 50, "F": 60, "T": 50, "OTHER": 15},
}
PEOPLE_DEFAULT = 60
#: Spanish words that end in -o or -a are needed for the ending even when their start is common.
ENDING_PEOPLE = 35
MIN_PEOPLE = {"en": 6, "es": 5}
ARCHIVES = {"en": 88, "es": 16}
USED = {
    "en": frozenset((9, 11, 17, 25, 27, 45, 57, 60, 62, 63, 68, 69, 71, 72, 73, 74, 76, 78, 81, 83, 84, 85)),
    "es": frozenset((0, 1, 6, 7, 8, 10, 15)),
}


def read_index(lang: str, index_dir: str | None):
    """Yields (word, clip, speaker, split) for every valid clip."""
    path = os.path.join(index_dir, f"{lang}-splits.tar.gz") if index_dir else None
    source = open(path, "rb") if path else urllib.request.urlopen(
        urllib.request.Request(INDEX.format(lang=lang), headers={"User-Agent": "Mozilla/5.0"}), timeout=60)
    with source, tarfile.open(fileobj=source, mode="r|gz") as archive:
        for member in archive:
            if member.name.endswith(".csv"):
                for r in csv.DictReader(codecs.getreader("utf8")(archive.extractfile(member))):
                    if r["VALID"] == "True":
                        yield r["WORD"], r["LINK"].split("/")[-1][: -len(".opus")], r["SPEAKER"][:10], os.path.basename(member.name)[:-4]


def archives_of(clips: Counter, archives: int) -> dict[str, tuple[int, int]]:
    """word -> the archives its first and last clip are in: words are in order, every archive holds as many clips."""
    size, seen, out = sum(clips.values()) / archives, 0, {}
    for word in sorted(clips):
        out[word] = (int(seen / size), int((seen + clips[word] - 1) / size))
        seen += clips[word]
    return out


def choose(lang: str, rows) -> dict[str, list]:
    clips, everybody, people = Counter(), defaultdict(set), defaultdict(dict)
    for word, clip, speaker, split in rows:
        everybody[word].add(speaker)
        if split == "train":
            clips[word] += 1
            people[word].setdefault(speaker, clip)
    archives, used = archives_of(clips, ARCHIVES[lang]), USED[lang]
    start = english_start if lang == "en" else spanish_start
    rng, pick = random.Random(SEED), {}
    for word in sorted(people):
        onset, ending = start(word), spanish_end(word) if lang == "es" else None
        if (onset or ending) is None or len(everybody[word]) < MIN_PEOPLE[lang] or not used.intersection(archives[word]):
            continue
        most = PEOPLE[lang].get(onset, PEOPLE_DEFAULT)
        if word in DRILL_WORDS:
            most = DRILL_PEOPLE
        elif ending in ("O", "A"):
            most = max(most, ENDING_PEOPLE)
        chosen = sorted(people[word].items())
        rng.shuffle(chosen)
        if archives[word][0] not in used:
            continue
        for speaker, clip in chosen[:most]:
            pick[f"{word}_{clip}"] = [word, speaker, "train", "", onset, ending]
    return pick


def main() -> None:
    if len(sys.argv) not in (2, 3):
        sys.exit(__doc__)
    out_dir, index_dir = sys.argv[1], sys.argv[2] if len(sys.argv) == 3 else None
    for lang in ARCHIVES:
        pick = choose(lang, read_index(lang, index_dir))
        with open(f"{out_dir}/{lang}_more.json", "w", encoding="utf8") as f:
            json.dump(pick, f)
        print(f"{lang}: {len(pick)} clips, {len({p[1] for p in pick.values()})} speakers, from " + " ".join(f"train/{n}" for n in sorted(USED[lang])))


if __name__ == "__main__":
    main()
