#!/usr/bin/env python3
"""Fetch a few GRID clips (and their word alignments) for one speaker without downloading the whole archive.

GRID audio-visual sentence corpus: M. Cooke, J. Barker, S. Cunningham, X. Shao (2006).
Zenodo record 3625687, licence CC BY 4.0.

Each speaker's archive is ~400 MB. This script reads only the zip central directory and the members it needs,
using HTTP Range requests. It transcodes each MPEG-1 clip (Chrome cannot decode MPEG-1) to all-intra H.264, so
seeking to any frame is cheap, then deletes the original.

Usage:  python3 -I eval/grid/fetch_grid.py SPEAKER COUNT OUT_DIR
Output: one JSON line per clip on stdout: {"id": "bbaf2n", "mp4": "/abs/path.mp4", "align": "<raw .align text>"}
"""
import datetime
import email.utils
import hashlib
import http.client
import io
import json
import logging
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
import zipfile
from email.message import Message

RECORD = "https://zenodo.org/api/records/3625687/files"
CLIP_ID = re.compile(r"^[a-z0-9]{6}$")
SPEAKER_ID = re.compile(r"^s([1-9]|[12][0-9]|3[0-4])$")

# GRID sentences are "command colour preposition letter digit adverb"; a clip id spells them with one character each.
COMMANDS = {"b": "bin", "l": "lay", "p": "place", "s": "set"}
COLOURS = {"b": "blue", "g": "green", "r": "red", "w": "white"}
PREPOSITIONS = {"a": "at", "b": "by", "i": "in", "w": "with"}
DIGITS = {"z": "zero", "0": "zero", "1": "one", "2": "two", "3": "three", "4": "four",
          "5": "five", "6": "six", "7": "seven", "8": "eight", "9": "nine"}
ADVERBS = {"a": "again", "n": "now", "p": "please", "s": "soon"}

# Words that carry the sounds Lip Check judges, weighted by how rare (and how useful) they are in GRID.
# Selection favours them so the rare classes (TH, V/F) get enough examples from a small download.
USEFUL = {"three": 4.0, "with": 2.0, "four": 2.0, "five": 2.0, "v": 2.0, "white": 1.5, "one": 1.5,
          "f": 1.0, "y": 1.0, "c": 1.0, "z": 1.0, "six": 1.0, "seven": 1.0, "set": 0.5, "s": 0.5, "x": 0.5}


RETRY_DELAYS_S = (2, 5, 15, 30, 60, 120)
RETRYABLE_STATUS = {429, 500, 502, 503, 504}
MAX_WAIT_S = 300


def retry_after(value: str | None, default: int) -> int:
    """Seconds to wait: Retry-After is either a number of seconds or an HTTP date."""
    if not value:
        return default
    if value.strip().isdigit():
        return min(int(value), MAX_WAIT_S)
    try:
        when = email.utils.parsedate_to_datetime(value)
    except (TypeError, ValueError):
        return default
    if when.tzinfo is None:
        when = when.replace(tzinfo=datetime.timezone.utc)
    seconds = (when - datetime.datetime.now(datetime.timezone.utc)).total_seconds()
    return max(1, min(int(seconds), MAX_WAIT_S))


def fetch(request: urllib.request.Request) -> tuple[bytes, Message]:
    """One HTTP request with backoff: Zenodo rate-limits bursts of range requests (HTTP 429)."""
    for attempt, delay in enumerate((*RETRY_DELAYS_S, None)):
        try:
            with urllib.request.urlopen(request, timeout=120) as response:
                return response.read(), response.headers  # case-insensitive lookup
        except urllib.error.HTTPError as error:
            if error.code not in RETRYABLE_STATUS or delay is None:
                raise
            wait = retry_after(error.headers.get("Retry-After"), delay)
        except (urllib.error.URLError, http.client.IncompleteRead, ConnectionError, TimeoutError):
            # A dropped connection mid-body is as transient as a refused one.
            if delay is None:
                raise
            wait = delay
        logging.info("HTTP retry %d in %ds: %s", attempt + 1, wait, request.full_url)
        time.sleep(wait)
    raise RuntimeError("unreachable")


class HttpRangeFile(io.RawIOBase):
    """A read-only, seekable view of a remote file, backed by HTTP Range requests."""

    def __init__(self, url: str) -> None:
        self.url, self.pos = url, 0
        _, headers = fetch(urllib.request.Request(url, method="HEAD"))
        self.size = int(headers["Content-Length"])

    def seekable(self) -> bool:
        return True

    def readable(self) -> bool:
        return True

    def tell(self) -> int:
        return self.pos

    def seek(self, offset: int, whence: int = 0) -> int:
        self.pos = {0: offset, 1: self.pos + offset, 2: self.size + offset}[whence]
        return self.pos

    def readinto(self, buffer: bytearray | memoryview) -> int:
        if self.pos >= self.size:
            return 0
        end = min(self.pos + len(buffer), self.size) - 1
        data, _ = fetch(urllib.request.Request(self.url, headers={"Range": f"bytes={self.pos}-{end}"}))
        if len(data) != end - self.pos + 1:
            # A server that ignores Range sends the whole file: using it as this slice would corrupt the zip.
            raise OSError(f"expected bytes {self.pos}-{end} of {self.url}, got {len(data)} bytes")
        buffer[: len(data)] = data
        self.pos += len(data)
        return len(data)


def open_remote_zip(name: str) -> zipfile.ZipFile:
    return zipfile.ZipFile(io.BufferedReader(HttpRangeFile(f"{RECORD}/{name}/content"), buffer_size=1 << 16))


def sentence(clip_id: str) -> list[str | None]:
    c, k, p, letter, digit, a = clip_id
    return [COMMANDS.get(c), COLOURS.get(k), PREPOSITIONS.get(p), letter, DIGITS.get(digit), ADVERBS.get(a)]


def usefulness(clip_id: str) -> float:
    return sum(USEFUL.get(word, 0.0) for word in sentence(clip_id) if word)


def pick(clip_ids: list[str], count: int) -> list[str]:
    """Most useful clips first; ties broken by a stable hash so reruns pick the same clips."""
    def key(cid: str) -> tuple[float, str]:
        return (-usefulness(cid), hashlib.sha1(cid.encode()).hexdigest())

    return sorted(clip_ids, key=key)[:count]


def alignment_folder(clip_ids: set[str], alignment_names: list[str]) -> str:
    """The alignments/<folder> whose files match these videos. On Zenodo, s5.zip's videos are aligned in
    alignments/s6 and s6.zip's in alignments/s5, so the folder is found by matching ids, not assumed."""
    folders: dict[str, set[str]] = {}
    for name in alignment_names:
        parts = name.split("/")
        if len(parts) == 3 and parts[0] == "alignments" and parts[2].endswith(".align"):
            folders.setdefault(parts[1], set()).add(parts[2][: -len(".align")])
    best = max(folders, key=lambda folder: len(folders[folder] & clip_ids))
    if not folders[best] & clip_ids:
        sys.exit("no alignment folder matches these clips")
    return best


def transcode(src: str, dst: str) -> None:
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", src, "-an", "-c:v", "libx264", "-g", "1", "-crf", "18",
         "-pix_fmt", "yuv420p", "-r", "25", "-movflags", "+faststart", dst],
        check=True,
    )


def main() -> None:
    logging.basicConfig(format="fetch_grid: %(message)s", level=logging.INFO)
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    speaker, count, out_dir = sys.argv[1], int(sys.argv[2]), os.path.abspath(sys.argv[3])
    if not SPEAKER_ID.match(speaker) or speaker == "s21":  # s21 has no video in GRID
        sys.exit(f"unknown GRID speaker: {speaker}")
    os.makedirs(out_dir, exist_ok=True)

    videos = open_remote_zip(f"{speaker}.zip")
    members = {}
    for name in videos.namelist():
        parts = name.split("/")
        if len(parts) == 2 and parts[0] == speaker and parts[1].endswith(".mpg") and CLIP_ID.match(parts[1][:-4]):
            members[parts[1][:-4]] = name
    alignments = open_remote_zip("alignments.zip")
    folder = alignment_folder(set(members), alignments.namelist())
    if folder != speaker:
        logging.info("%s: videos are aligned in alignments/%s", speaker, folder)

    for clip_id in pick(sorted(members), count):
        try:
            align = alignments.read(f"alignments/{folder}/{clip_id}.align").decode("ascii")
        except KeyError:
            logging.warning("skip %s/%s: no alignment", speaker, clip_id)
            continue
        mpg = os.path.join(out_dir, f"{clip_id}.mpg")
        mp4 = os.path.join(out_dir, f"{clip_id}.mp4")
        with open(mpg, "wb") as f:
            f.write(videos.read(members[clip_id]))
        try:
            transcode(mpg, mp4)
        finally:
            os.remove(mpg)
        # stdout is the data channel (JSON lines) read by eval/extract.ts
        sys.stdout.write(json.dumps({"id": clip_id, "mp4": mp4, "align": align}) + "\n")
        sys.stdout.flush()


if __name__ == "__main__":
    main()
