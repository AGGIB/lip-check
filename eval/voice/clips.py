"""The spectrograms written by fetchWords.ts, with the sound each clip starts or ends with and who said it.

Usage:  python clips.py DATA_DIR     writes the words of each exam: DATA_DIR/word_groups.json, and accent_groups.json for the
                                     Russian words nobody said in training
"""
import glob
import json
import os
import sys
import zlib
from typing import NamedTuple

import numpy as np

from pick_more import DRILL_WORDS

BANDS, CLIP_ROWS = 32, 100
CLASSES = {
    # SB is the Spanish b/v of running speech: the lips only come close, so it sounds nothing like an English B.
    "onset": ("W", "V", "TH", "S", "F", "T", "B", "SB", "HX", "VOW", "OTHER"),
    "ending": ("O", "A", "E", "OTHER"),
}
#: Position of the label in a pick file entry.
FIELD = {"onset": 4, "ending": 5}
#: folder -> language of its files -> the pick file that lists its clips. `mel` holds the first exam.
SOURCES = {
    "mel": {"en": "en_pick", "es": "es_pick"},
    "mel-train": {"en": "en_more", "es": "es_more"},
    # The learners' own language, and two English archives that were missed at first: "tree", "van", "vase" are in them.
    "mel-accent": {"en": "en_more", "ru": "ru_accent"},
}
#: Exam words filed under the wrong sound in words.json. Left there so the exam stays the same; training must not learn them.
MISFILED = {"written": None, "hour": "VOW", "thus": None}
PEAK_PERCENTILE = 0.95
#: Words are held out in families with the same beginning ("vaccine", "vaccines"), so a relative does not give them away.
FAMILY_LETTERS = 4
#: Decides which families are held out. Chosen by counting: both parts get enough of the rare sounds (TH, V, Spanish J).
FAMILY_SALT = 193
WORDS_FOR = {"training": 0, "choose": 1, "test": 2}
ACCENT_WORDS = frozenset(("три",))


def words_for(word: str, taught: frozenset[str]) -> int:
    """A fifth of the word families is never trained on: half of them to choose the settings, half for the last exam.

    `taught` are the beginnings of the drill words and of the first exam's words, which are always trained on. So is "три",
    the mistake everybody makes in "three".
    """
    family = word[:FAMILY_LETTERS]
    part = zlib.crc32(f"{FAMILY_SALT}{family}".encode()) % 10
    return 0 if family in taught or part > 1 else part + 1


def taught_families(drill_words: frozenset[str]) -> frozenset[str]:
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "words.json"), encoding="utf8") as f:
        lists = json.load(f)
    exam = {w for heads in lists.values() for sounds in heads.values() for words in sounds.values() for w in words.split()}
    return frozenset(w[:FAMILY_LETTERS] for w in exam | drill_words | ACCENT_WORDS)


class Spectrograms:
    """All clips, left on disk: only the rows asked for are read."""

    def __init__(self, files: list[np.ndarray], kept: list[np.ndarray]):
        self._files = files
        self._file = np.concatenate([np.full(len(k), i) for i, k in enumerate(kept)])
        self._row = np.concatenate(kept)

    def __len__(self) -> int:
        return len(self._row)

    def __getitem__(self, idx: np.ndarray) -> np.ndarray:
        out = np.empty((len(idx), CLIP_ROWS, BANDS), np.uint8)
        files, rows = self._file[idx], self._row[idx]
        for f in np.unique(files):
            here = files == f
            out[here] = self._files[f][rows[here]]
        return out


class Clips(NamedTuple):
    mel: Spectrograms
    label: np.ndarray
    word: np.ndarray
    lang: np.ndarray
    #: 0-9 by a hash of the speaker: 0-7 train, 8 choose, 9 test. Nobody is in two parts.
    bucket: np.ndarray
    #: One of WORDS_FOR: whether the word itself may be trained on.
    words_for: np.ndarray
    #: First row of the word and the row after its last one.
    start: np.ndarray
    end: np.ndarray
    peak: np.ndarray


def peak_levels(mel: np.ndarray, start: np.ndarray, end: np.ndarray) -> np.ndarray:
    """Same as `wordPeak` in src/voice/soundModel.ts: the 95th percentile of the word's own rows, in dB."""
    def one(m, a, b):
        v = np.sort(m[a:b], axis=None)
        return v[int(PEAK_PERCENTILE * (len(v) - 1))] / 2 - 90
    return np.array([one(m, a, b) for m, a, b in zip(mel, start, end)], np.float32)


def _label(entry: list, head: str, lang: str) -> str | None:
    if head == "onset" and lang == "en" and entry[0] in MISFILED:
        return MISFILED[entry[0]]
    label = entry[FIELD[head]]
    return "SB" if head == "onset" and lang == "es" and label == "B" else label


def load(data_dir: str, head: str) -> Clips:
    taught = taught_families(DRILL_WORDS)
    files, kept, rows, peaks = [], [], [], []
    for folder, lists in SOURCES.items():
        picks = {lang: json.load(open(f"{data_dir}/{name}.json", encoding="utf8")) for lang, name in lists.items()}
        paths = sorted(glob.glob(f"{data_dir}/{folder}/*.u8"))
        if not paths:
            raise FileNotFoundError(f"No clips in {data_dir}/{folder}. Fetch them first, see eval/README.md.")
        for path in paths:
            base, lang = path[:-3], os.path.basename(path)[:2]
            keys, spans = json.load(open(f"{base}.json")), json.load(open(f"{base}.spans.json"))
            mel = np.memmap(path, np.uint8, "r", shape=(len(keys), CLIP_ROWS, BANDS))
            here, info = [], []
            for i, (key, span) in enumerate(zip(keys, spans)):
                entry = picks[lang].get(key)
                label = _label(entry, head, lang) if entry and span else None
                if label is not None:
                    here.append(i)
                    info.append((CLASSES[head].index(label), entry[0], lang, zlib.crc32(entry[1].encode()) % 10, words_for(entry[0], taught), *span))
            if not here:
                continue
            files.append(mel)
            kept.append(np.array(here))
            rows += info
            peaks.append(peak_levels(mel[here], [r[5] for r in info], [r[6] for r in info]))
    label, word, lang, bucket, held, start, end = (np.array(column) for column in zip(*rows))
    return Clips(Spectrograms(files, kept), label, word, lang, bucket, held, start, end, np.concatenate(peaks))


def held_words(words: set[str]) -> dict[str, list[str]]:
    taught = taught_families(DRILL_WORDS)
    return {part: sorted(w for w in words if words_for(w, taught) == WORDS_FOR[part]) for part in ("choose", "test")}


def _words_in(path: str) -> set[str]:
    return {entry[0] for entry in json.load(open(path, encoding="utf8")).values()}


def word_groups(data_dir: str) -> dict[str, list[str]]:
    """The words of the later exams, for evaluate.ts and calibrate.ts."""
    words = _words_in(f"{data_dir}/en_more.json") | _words_in(f"{data_dir}/es_more.json")
    return {"drills": sorted(words & DRILL_WORDS), **held_words(words)}


if __name__ == "__main__":
    data = sys.argv[1]
    for name, groups in (("word_groups", word_groups(data)), ("accent_groups", held_words(_words_in(f"{data}/ru_accent.json")))):
        with open(f"{data}/{name}.json", "w", encoding="utf8") as f:
            json.dump(groups, f, ensure_ascii=False)
