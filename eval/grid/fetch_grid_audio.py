#!/usr/bin/env python3
"""Fetch the sound of the GRID clips whose lip features are already in eval/data/grid (CC BY 4.0, Zenodo 3625687).

Reads only the needed wav files out of the 2.6 GB audio archive with HTTP Range requests.

Usage:  python3 -I eval/grid/fetch_grid_audio.py FEATURES_DIR OUT_DIR SPEAKER...
Output: OUT_DIR/<speaker>/<clip>.wav (25 kHz mono). Delete them after eval/voice/together.ts has read them.
"""
import importlib.util
import json
import logging
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("fetch_grid", os.path.join(HERE, "fetch_grid.py"))
fetch_grid = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fetch_grid)


def main() -> None:
    logging.basicConfig(format="fetch_grid_audio: %(message)s", level=logging.INFO)
    if len(sys.argv) < 4:
        sys.exit(__doc__)
    features, out_dir, speakers = sys.argv[1], sys.argv[2], sys.argv[3:]
    archive = fetch_grid.open_remote_zip("audio_25k.zip")
    folders: dict[str, dict[str, str]] = {}
    for name in archive.namelist():
        if name.endswith(".wav"):
            folder, base = name.rsplit("/", 1)
            folders.setdefault(folder, {})[base[: -len(".wav")]] = name
    for speaker in speakers:
        with open(os.path.join(features, f"{speaker}.json"), encoding="utf8") as f:
            wanted = [clip["id"] for clip in json.load(f)["clips"]]
        # Like the alignments, s5 and s6 may be swapped: match by clip ids, not by folder name.
        folder = max(folders, key=lambda key: len(set(wanted) & folders[key].keys()))
        os.makedirs(os.path.join(out_dir, speaker), exist_ok=True)
        got = 0
        for clip in wanted:
            path = os.path.join(out_dir, speaker, f"{clip}.wav")
            if clip in folders[folder]:
                if not os.path.exists(path):
                    data = archive.read(folders[folder][clip])
                    with open(path, "wb") as f:
                        f.write(data)
                got += 1
        logging.info("%s: %d of %d clips from %s", speaker, got, len(wanted), folder)


if __name__ == "__main__":
    main()
