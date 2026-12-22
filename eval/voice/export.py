#!/usr/bin/env python3
"""Packs the trained sound classifiers into the JSON the app loads (int8 weights, see src/voice/soundModel.ts).

Usage: python export.py TRAIN_OUT_DIR OUT.json [--final]     (--final packs the models trained on every speaker)
"""
import base64
import json
import sys

import numpy as np

from train import CLASSES, LEAD


def pack(w: np.ndarray) -> str:
    w = w.astype(np.float64).ravel()
    scale = float(np.abs(w).max() / 127) or 1.0
    return f"{scale!r}:{base64.b64encode(np.round(w / scale).astype(np.int8).tobytes()).decode()}"


def head(path: str, name: str) -> dict:
    data = np.load(path)
    layers = {f"{layer}{short}": pack(data[f"{layer}.{full}"]) for layer in ("c1", "c2", "c3", "d1", "d2") for short, full in (("w", "weight"), ("b", "bias"))}
    widths = [len(data[f"c{i}.bias"]) for i in (1, 2, 3)]
    return {"classes": CLASSES[name], "lead": LEAD[name], "widths": widths, "hidden": len(data["d1.bias"]), **layers}


def main() -> None:
    out_dir, out = sys.argv[1:3]
    suffix = "-final" if "--final" in sys.argv else ""
    model = {
        "version": 1,
        "source": "Multilingual Spoken Words Corpus (MLCommons, CC BY 4.0), eval/voice/train.py",
        "heads": {name: head(f"{out_dir}/{name}{suffix}.npz", name) for name in CLASSES},
    }
    with open(out, "w") as f:
        json.dump(model, f)
    print(f"{out}: {len(json.dumps(model)) // 1024} KB")


if __name__ == "__main__":
    main()
