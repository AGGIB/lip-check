#!/usr/bin/env python3
"""Packs the trained sound classifiers into the JSON the app loads (int8 weights, see src/voice/soundModel.ts).

Usage: python export.py TRAIN_OUT_DIR OUT.json [MODEL.json [SHARE]]
       A head that was not trained this time is taken as it is from MODEL.json, the model the app has now.
       SHARE averages a head with the old one: 0.5 is halfway. Only for a head that went on from it (train.py --start).
       The average keeps most of what the new one learned and loses much less of what the old one knew.
"""
import base64
import json
import os
import sys

import numpy as np

from clips import CLASSES
from train import LEAD, unpack

CONVS = 9
LAYERS = tuple(f"c{i + 1}" for i in range(CONVS)) + ("d1", "d2")


def pack(w: np.ndarray) -> str:
    w = w.astype(np.float64).ravel()
    scale = float(np.abs(w).max() / 127) or 1.0
    return f"{scale!r}:{base64.b64encode(np.round(w / scale).astype(np.int8).tobytes()).decode()}"


def head(path: str, name: str, old: dict | None, share: float) -> dict:
    data = np.load(path)

    def weights(layer: str, short: str, full: str) -> np.ndarray:
        new = data[f"{layer}.{full}"]
        return new if old is None or share == 1 else share * new + (1 - share) * np.array(unpack(old[f"{layer}{short}"], new.shape))

    layers = {f"{layer}{short}": pack(weights(layer, short, full)) for layer in LAYERS for short, full in (("w", "weight"), ("b", "bias"))}
    widths = [len(data[f"c{i}.bias"]) for i in (1, 4, 7)]
    return {"classes": CLASSES[name], "lead": LEAD[name], "widths": widths, "hidden": len(data["d1.bias"]), **layers}


def head_or_old(path: str, name: str, old: dict | None, share: float) -> dict:
    if os.path.exists(path):
        return head(path, name, old, share)
    if old is None:
        sys.exit(f"{path} is missing, and no model was given to take the {name} head from")
    print(f"{name}: not trained this time, the old one stays")
    return old


def main() -> None:
    if len(sys.argv) not in (3, 4, 5):
        sys.exit(__doc__)
    out_dir, out, *rest = sys.argv[1:]
    old = {}
    if rest:
        with open(rest[0], encoding="utf8") as f:
            old = json.load(f)["heads"]
    share = float(rest[1]) if len(rest) > 1 else 1.0
    if not 0 < share <= 1:
        sys.exit(f"SHARE must be above 0 and at most 1, not {share}")
    model = {
        "version": 2,
        "source": "Multilingual Spoken Words Corpus (MLCommons, CC BY 4.0), eval/voice/train.py",
        "heads": {name: head_or_old(f"{out_dir}/{name}.npz", name, old.get(name), share) for name in CLASSES},
    }
    with open(out, "w") as f:
        json.dump(model, f)
    print(f"{out}: {len(json.dumps(model)) // 1024} KB")


if __name__ == "__main__":
    main()
