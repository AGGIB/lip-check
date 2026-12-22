#!/usr/bin/env python3
"""Packs the trained sound classifiers into the JSON the app loads (int8 weights, see src/voice/soundModel.ts).

Usage: python export.py TRAIN_OUT_DIR OUT.json
"""
import base64
import json
import sys

import numpy as np

from clips import CLASSES
from train import LEAD

CONVS = 9
LAYERS = tuple(f"c{i + 1}" for i in range(CONVS)) + ("d1", "d2")


def pack(w: np.ndarray) -> str:
    w = w.astype(np.float64).ravel()
    scale = float(np.abs(w).max() / 127) or 1.0
    return f"{scale!r}:{base64.b64encode(np.round(w / scale).astype(np.int8).tobytes()).decode()}"


def head(path: str, name: str) -> dict:
    data = np.load(path)
    layers = {f"{layer}{short}": pack(data[f"{layer}.{full}"]) for layer in LAYERS for short, full in (("w", "weight"), ("b", "bias"))}
    widths = [len(data[f"c{i}.bias"]) for i in (1, 4, 7)]
    return {"classes": CLASSES[name], "lead": LEAD[name], "widths": widths, "hidden": len(data["d1.bias"]), **layers}


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    out_dir, out = sys.argv[1:]
    model = {
        "version": 2,
        "source": "Multilingual Spoken Words Corpus (MLCommons, CC BY 4.0), eval/voice/train.py",
        "heads": {name: head(f"{out_dir}/{name}.npz", name) for name in CLASSES},
    }
    with open(out, "w") as f:
        json.dump(model, f)
    print(f"{out}: {len(json.dumps(model)) // 1024} KB")


if __name__ == "__main__":
    main()
