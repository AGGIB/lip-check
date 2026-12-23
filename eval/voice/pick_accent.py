#!/usr/bin/env python3
"""Adds Russian words from the Multilingual Spoken Words Corpus: the learners' own T, S, F and V. Standard library only.

An English "tree" stands in for a learner's "three" badly: the learner says "три". Russian words that start with the sounds
people put in place of TH and W teach the network those sounds, and show whether it hears them (exam `accent` in
evaluate.ts). Few people recorded Russian (about 880, some of them tens of thousands of words), so the number of clips is
limited per person and kind of start, not per word.

Usage:  python3 pick_accent.py OUT_DIR [INDEX_DIR]     writes OUT_DIR/ru_accent.json, same fields as {en,es}_more.json
"""
import bisect
import json
import random
import sys
from collections import Counter, defaultdict

from pick_more import SEED, read_index
from sounds import russian_start

#: First word of every training archive, read from the archives themselves. All words from б to х are in four of the seven.
ARCHIVE_STARTS = ("", "действия", "который", "оказалось", "проводить", "статуса", "это")
USED = (0, 1, 4, 5)
#: Clips per person and kind of start (letter + what follows it). Rare sounds take nearly everything there is.
CLIPS = {"T": 40, "F": 60, "HX": 40, "V": 30, "S": 20, "B": 12, "VOW": 6, "OTHER": 3}
#: Recordings of one word by one person: "три" is the mistake to catch, and few words start with "фр".
SAME_WORD = {"T": 3, "F": 3}


def kind_of_start(word: str) -> str:
    """The letter and what follows it: "три", "тин" and "так" are three different sounds."""
    letter, following = word[0], word[1]
    if following == "р" or word.startswith("стр"):
        return f"{letter}р"
    return letter + ("soft" if following in "иеёюяь" else "vowel" if following in "аоуыэ" else "cluster")


def in_used_archive(word: str, split: str) -> bool:
    return split != "train" or bisect.bisect_right(ARCHIVE_STARTS, word) - 1 in USED


def choose(rows) -> dict[str, list]:
    """`rows`: (word, clip, speaker, split) of every valid clip."""
    clips = defaultdict(lambda: defaultdict(list))
    for word, clip, speaker, split in rows:
        onset = russian_start(word)
        if onset is not None and in_used_archive(word, split):
            clips[speaker, onset, kind_of_start(word) if onset != "OTHER" else ""][word].append((clip, split))
    rng, pick = random.Random(SEED), {}
    for (speaker, onset, _), words in sorted(clips.items()):
        # Every word once before any word twice.
        turns = [(turn, rng.random(), word, clip, split)
                 for word, takes in sorted(words.items()) for turn, (clip, split) in enumerate(sorted(takes)[: SAME_WORD.get(onset, 1)])]
        for _, _, word, clip, split in sorted(turns)[: CLIPS[onset]]:
            pick[f"{word}_{clip}"] = [word, speaker, split, "", onset, None]
    return pick


def main() -> None:
    if len(sys.argv) not in (2, 3):
        sys.exit(__doc__)
    pick = choose(read_index("ru", sys.argv[2] if len(sys.argv) == 3 else None))
    with open(f"{sys.argv[1]}/ru_accent.json", "w", encoding="utf8") as f:
        json.dump(pick, f, ensure_ascii=False)
    print(f"ru: {len(pick)} clips, {len({p[1] for p in pick.values()})} speakers, from dev/0 test/0 " + " ".join(f"train/{n}" for n in USED))
    print(dict(Counter(p[4] for p in pick.values())))


if __name__ == "__main__":
    main()
