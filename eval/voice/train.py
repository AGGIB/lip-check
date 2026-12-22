#!/usr/bin/env python3
"""Trains the on-device sound classifiers: which consonant a word starts with, and which vowel it ends with.

Needs `pip install mlx numpy` (local, free). Input: the spectrogram shards written by eval/voice/fetchWords.ts plus the
speech spans written by eval/voice/spans.ts. Speakers are split by a hash of their id: nobody is in two parts.

Usage:  python train.py DATA_DIR HEAD OUT_DIR [seed] [--final]     HEAD = onset | ending
        --final trains on every speaker (tried and rejected, see report.md); without it, 80 % train / 10 % choose / 10 % test.
"""
import glob
import json
import os
import sys
import zlib

import mlx.core as mx
import mlx.nn as nn
import mlx.optimizers as optim
import numpy as np

BANDS, FRAMES = 32, 40
CLASSES = {
    # SB is the Spanish b/v of running speech: the lips only come close, so it sounds nothing like an English B.
    "onset": ["W", "V", "TH", "S", "F", "T", "B", "SB", "HX", "VOW", "OTHER"],
    "ending": ["O", "A", "E", "OTHER"],
}
FIELD = {"onset": 4, "ending": 5}
#: Rows of context before the anchor (the first row of speech, or the last one for endings).
LEAD = {"onset": 8, "ending": 32}
#: Ten kinds of start need longer than four kinds of ending.
STEPS, BATCH = {"onset": 6000, "ending": 3000}, 256
#: MLX keeps freed buffers for reuse without a limit, which can push a 16 GB laptop into swap.
CACHE_BYTES = 256 << 20
#: Channels of the three convolutions and the size of the hidden layer.
WIDTHS, HIDDEN = (24, 48, 72), 96


def load(data_dir: str, head: str):
    xs, ys, speakers, words, all_spans, langs = [], [], [], [], [], []
    for lang in ("en", "es"):
        pick = json.load(open(f"{data_dir}/{lang}_pick.json"))
        for path in sorted(glob.glob(f"{data_dir}/mel/{lang}-*.u8")):
            if not os.path.exists(path[:-3] + ".spans.json"):
                sys.exit(f"{path} has no speech spans: run eval/voice/spans.ts first")
            keys = json.load(open(path[:-3] + ".json"))
            spans = json.load(open(path[:-3] + ".spans.json"))
            mel = np.fromfile(path, np.uint8).reshape(len(keys), 100, BANDS)
            for i, (key, span) in enumerate(zip(keys, spans)):
                label = pick[key][FIELD[head]]
                if head == "onset" and lang == "es" and label == "B":
                    label = "SB"
                if span is None or label not in CLASSES[head]:
                    continue
                xs.append(mel[i]); ys.append(CLASSES[head].index(label)); speakers.append(pick[key][1])
                words.append(pick[key][0]); langs.append(lang)
                all_spans.append(span)
    return np.stack(xs), np.array(ys), np.array(speakers), np.array(words), np.array(all_spans), np.array(langs)


def window(mel: np.ndarray, anchors: np.ndarray, head: str) -> np.ndarray:
    """dB rows around the anchor; rows outside the clip are silence."""
    rows = anchors[:, None] - LEAD[head] + np.arange(FRAMES)[None]
    inside = (rows >= 0) & (rows < 100)
    out = mel[np.arange(len(mel))[:, None], np.clip(rows, 0, 99)].astype(np.float32) / 2 - 90
    out[~inside] = -90
    return out


def normalise(db: np.ndarray, peak: np.ndarray) -> np.ndarray:
    """Relative to the word's loudest level: the model hears shape, not how close the phone is."""
    return np.clip((db - peak[:, None, None]) / 20 + 1.5, -1.5, 2.0)


def peak_level(mel: np.ndarray, spans: np.ndarray) -> np.ndarray:
    """Same as `wordPeak` in src/voice/soundModel.ts: the 95th percentile of the word's own rows."""
    def one(m, a, b):
        v = np.sort(m[a:b].ravel())
        return v[int(0.95 * (len(v) - 1))] / 2 - 90
    return np.array([one(m, a, b) for m, (a, b) in zip(mel, spans)], np.float32)


def augment(mel, anchors, peaks, head, rng):
    """What a phone does to a studio-clean word: room noise, microphone colour, a slightly misplaced edge."""
    n = len(mel)
    jitter = rng.integers(-3, 6, n) if head == "onset" else rng.integers(-6, 5, n)
    db = window(mel, anchors + jitter, head)
    tilt = rng.normal(0, 4, (n, 1, 1)) * np.linspace(-1, 1, BANDS)[None, None]
    knots = rng.normal(0, 2.5, (n, 6))
    colour = np.stack([np.interp(np.linspace(0, 5, BANDS), np.arange(6), k) for k in knots])[:, None]
    db = db + tilt + colour
    snr = rng.uniform(8, 55, (n, 1, 1))
    noise = peaks[:, None, None] - snr + np.linspace(6, -8, BANDS)[None, None] * rng.uniform(0, 1.5, (n, 1, 1)) + rng.normal(0, 3.5, db.shape)
    db = 10 * np.log10(10 ** (db / 10) + 10 ** (noise / 10))
    # A formant shift of up to one band stands in for longer and shorter vocal tracts.
    shift = rng.integers(-1, 2, n)
    db = np.stack([np.roll(d, s, axis=1) for d, s in zip(db, shift)])
    x = normalise(db, peaks + rng.normal(0, 2, n))
    # Hide a random strip of time or frequency so no single cue is enough.
    for i in np.flatnonzero(rng.random(n) < 0.5):
        a, w = rng.integers(0, BANDS), rng.integers(1, 6)
        x[i, :, a : a + w] = x[i].mean()
    return x


class Net(nn.Module):
    def __init__(self, classes: int):
        super().__init__()
        self.c1 = nn.Conv2d(1, WIDTHS[0], 3, padding=1)
        self.c2 = nn.Conv2d(WIDTHS[0], WIDTHS[1], 3, padding=1)
        self.c3 = nn.Conv2d(WIDTHS[1], WIDTHS[2], 3, padding=1)
        self.n1, self.n2, self.n3 = (nn.BatchNorm(w) for w in WIDTHS)
        self.d1 = nn.Linear(5 * 4 * WIDTHS[2], HIDDEN)
        self.d2 = nn.Linear(HIDDEN, classes)
        self.drop = nn.Dropout(0.3)

    def __call__(self, x):
        pool = nn.MaxPool2d(2, 2)
        x = x[..., None]
        for c, n in ((self.c1, self.n1), (self.c2, self.n2), (self.c3, self.n3)):
            x = pool(nn.relu(n(c(x))))
        x = self.drop(x.reshape(x.shape[0], -1))
        return self.d2(self.drop(nn.relu(self.d1(x))))

    def folded(self) -> dict[str, np.ndarray]:
        """Weights with the batch normalisation multiplied into the convolutions: the phone runs plain layers."""
        out = {}
        for i, (c, n) in enumerate(((self.c1, self.n1), (self.c2, self.n2), (self.c3, self.n3)), 1):
            gain = np.array(n.weight) / np.sqrt(np.array(n.running_var) + n.eps)
            out[f"c{i}.weight"] = np.array(c.weight) * gain[:, None, None, None]
            out[f"c{i}.bias"] = (np.array(c.bias) - np.array(n.running_mean)) * gain + np.array(n.bias)
        for name, layer in (("d1", self.d1), ("d2", self.d2)):
            out[f"{name}.weight"], out[f"{name}.bias"] = np.array(layer.weight), np.array(layer.bias)
        return out


def predict(model, x):
    model.eval()
    out = [np.array(mx.softmax(model(mx.array(x[i : i + 2048])), axis=1)) for i in range(0, len(x), 2048)]
    model.train()
    return np.concatenate(out)


def main() -> None:
    data_dir, head, out_dir = sys.argv[1:4]
    seed = int(sys.argv[4]) if len(sys.argv) > 4 and sys.argv[4].isdigit() else 1
    final = "--final" in sys.argv
    classes = CLASSES[head]
    mel, y, speakers, words, spans, langs = load(data_dir, head)
    anchors = spans[:, 0] if head == "onset" else spans[:, 1]
    peaks = peak_level(mel, spans)
    bucket = np.array([zlib.crc32(s.encode()) % 10 for s in speakers])
    train = np.arange(len(y)) if final else np.flatnonzero(bucket < 8)
    parts = {"choose": np.flatnonzero(bucket == 8), "test": np.flatnonzero(bucket == 9)}
    print(f"{head}: {len(y)} clips, {len(set(speakers))} speakers, " + " ".join(f"{c}:{(y == i).sum()}" for i, c in enumerate(classes)), flush=True)

    mx.set_cache_limit(CACHE_BYTES)
    rng = np.random.default_rng(seed)
    mx.random.seed(seed)
    model = Net(len(classes))
    schedule = optim.join_schedules([optim.linear_schedule(1e-4, 3e-3, 200), optim.cosine_decay(3e-3, STEPS[head] - 200, 2e-5)], [200])
    opt = optim.AdamW(learning_rate=schedule, weight_decay=0.02)
    by_class = [train[y[train] == c] for c in range(len(classes))]

    def loss_fn(m, x, t):
        return nn.losses.cross_entropy(m(x), t, label_smoothing=0.05, reduction="mean")

    step = nn.value_and_grad(model, loss_fn)
    for i in range(STEPS[head]):
        # Every class equally often, whatever the corpus holds.
        t = rng.integers(0, len(classes), BATCH)
        idx = np.array([by_class[c][rng.integers(len(by_class[c]))] for c in t])
        x = augment(mel[idx], anchors[idx], peaks[idx], head, rng)
        loss, grads = step(model, mx.array(x), mx.array(t))
        opt.update(model, grads)
        mx.eval(model.state, opt.state, loss)
        if (i + 1) % 1000 == 0 and not final:
            k = parts["choose"]
            p = predict(model, normalise(window(mel[k], anchors[k], head), peaks[k]))
            recall = np.mean([(p[y[k] == c].argmax(1) == c).mean() for c in range(len(classes))])
            print(f"step {i + 1} loss {float(loss):.3f} balanced accuracy {recall:.3f}", flush=True)

    os.makedirs(out_dir, exist_ok=True)
    name = f"{head}{'-final' if final else ''}"
    np.savez(f"{out_dir}/{name}.npz", **model.folded())
    if not final:
        k = parts["test"]
        p = predict(model, normalise(window(mel[k], anchors[k], head), peaks[k]))
        np.savez(f"{out_dir}/{name}-test.npz", p=p, y=y[k], words=words[k], langs=langs[k])
        print("confusion, held-out speakers (rows: said, columns: heard, %)\n       " + " ".join(f"{c:>5}" for c in classes))
        for c, label in enumerate(classes):
            row = np.bincount(p[y[k] == c].argmax(1), minlength=len(classes)) / max(1, (y[k] == c).sum())
            print(f"{label:>6} " + " ".join(f"{100 * v:5.0f}" for v in row) + f"   n={(y[k] == c).sum()}")


if __name__ == "__main__":
    main()
