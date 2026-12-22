#!/usr/bin/env python3
"""Trains the on-device sound classifiers: which consonant a word starts with, and which vowel it ends with.

Needs `pip install mlx numpy` (local, free). Input: the spectrograms and speech spans written by fetchWords.ts and
spans.ts. Speakers are split by a hash of their id: 80 % train, 10 % choose, 10 % test. A fifth of the word
families is not trained on either (clips.py), to see how the network does on words it does not know. The test speakers
are never looked at here.

Usage:  python train.py DATA_DIR HEAD OUT_DIR [--steps N] [--seed N]     HEAD = onset | ending
"""
import argparse
import os
import queue
import threading
import time
from collections import Counter
from functools import partial

import mlx.core as mx
import mlx.nn as nn
import mlx.optimizers as optim
import numpy as np
from mlx.utils import tree_flatten

from augment import FRAMES, LOWEST, SPARE, augment, to_units
from clips import CLASSES, CLIP_ROWS, WORDS_FOR, Clips, load
from pick_more import DRILL_WORDS

#: Rows of context before the anchor (the first row of speech, or the row after the last one for endings).
LEAD = {"onset": 8, "ending": 56}
#: Channels of the three stages and the size of the hidden layer.
WIDTHS = {"onset": (32, 64, 96), "ending": (24, 48, 72)}
HIDDEN = {"onset": 128, "ending": 96}
STEPS = {"onset": 20000, "ending": 6000}
#: How often each class is drawn. The sounds that are hard to tell apart come more often.
SHARE = {"onset": (1, 1.4, 1.5, 1.1, 1.3, 1.1, 1.1, 1, 1, 1, 1.5), "ending": (1.2, 1.2, 0.8, 1)}
#: How far the detected edge of the word may be off, in rows.
EDGE_ERROR = {"onset": (-3, 5), "ending": (-5, 4)}
BATCH, LEARNING_RATE, WARM_UP, WEIGHT_DECAY, DROPOUT, SMOOTHING = 192, 2e-3, 300, 0.03, 0.15, 0.02
#: Weight of the second task, naming the word. Only words said by enough people take part.
WORD_TASK, WORD_MIN_CLIPS = 0.3, 20
#: Share of words that go on as somebody else's word after this many rows.
SPLICED, SPLICE_AFTER = 0.15, (12, 30)
#: The words of the drills and their look-alikes come this much more often than other words.
DRILL_WEIGHT = 3
#: The final weights are an average over the last part of training.
AVERAGE_FROM, AVERAGE_EVERY, AVERAGE_KEEP = 0.6, 100, 0.8
READERS, READY_BATCHES = 4, 12
#: MLX keeps freed buffers for reuse without a limit, which can push a 16 GB laptop into swap.
CACHE_BYTES = 512 << 20


class Net(nn.Module):
    """Three stages of three convolutions, see src/voice/network.ts. The word head exists only in training."""

    def __init__(self, head: str, words: int):
        super().__init__()
        widths, hidden = WIDTHS[head], HIDDEN[head]
        sizes = [(a if i == 0 else b, b, 2 if i == 0 else 1) for a, b in zip((1, *widths), widths) for i in range(3)]
        self.convs = [nn.Conv2d(a, b, 3, stride=stride, padding=1, bias=False) for a, b, stride in sizes]
        self.norms = [nn.BatchNorm(b) for _, b, _ in sizes]
        self.d1 = nn.Linear(16 * widths[-1], hidden)
        self.d2 = nn.Linear(hidden, len(CLASSES[head]))
        self.words = nn.Linear(hidden, words)
        self.drop = nn.Dropout(DROPOUT)

    def __call__(self, x: mx.array) -> tuple[mx.array, mx.array]:
        x = halved = x[..., None]
        for i, (conv, norm) in enumerate(zip(self.convs, self.norms)):
            y = norm(conv(x))
            x = nn.relu(y + halved if i % 3 == 2 else y)
            halved = x if i % 3 == 0 else halved
        n, rows, bands, channels = x.shape
        x = x.reshape(n, rows // 2, 2, bands, channels).mean(2).reshape(n, -1)
        x = self.drop(nn.relu(self.d1(self.drop(x))))
        return self.d2(x), self.words(x)


def folded(weights: dict[str, np.ndarray], eps: float = 1e-5) -> dict[str, np.ndarray]:
    """Batch normalisation multiplied into the convolutions: the phone runs plain layers."""
    out = {f"{layer}.{part}": weights[f"{layer}.{part}"] for layer in ("d1", "d2") for part in ("weight", "bias")}
    for i in range(9):
        norm = {part: weights[f"norms.{i}.{part}"] for part in ("weight", "bias", "running_mean", "running_var")}
        gain = norm["weight"] / np.sqrt(norm["running_var"] + eps)
        out[f"c{i + 1}.weight"] = weights[f"convs.{i}.weight"] * gain[:, None, None, None]
        out[f"c{i + 1}.bias"] = norm["bias"] - norm["running_mean"] * gain
    return out


def cut(clips: Clips, idx: np.ndarray, head: str, spare: int = 0) -> np.ndarray:
    """Rows around the anchor of each clip; rows outside the recording are silence."""
    anchor = (clips.start if head == "onset" else clips.end)[idx]
    rows = anchor[:, None] - LEAD[head] - spare + np.arange(FRAMES + 2 * spare)[None]
    out = clips.mel[idx][np.arange(len(idx))[:, None], np.clip(rows, 0, CLIP_ROWS - 1)]
    out[(rows < 0) | (rows >= CLIP_ROWS)] = 0
    return out


def predict(net: Net, clips: Clips, idx: np.ndarray, head: str) -> np.ndarray:
    net.eval()
    out = []
    for part in np.array_split(idx, len(idx) // 2048 + 1):
        db = mx.array(cut(clips, part, head)).astype(mx.float32) / 2 - 90
        out.append(np.array(mx.softmax(net(to_units(db, mx.array(clips.peak[part])))[0], axis=1)))
    net.train()
    return np.concatenate(out)


class Sampler:
    """Draws a class first and then a clip, so rare sounds and rare words are heard often enough."""

    def __init__(self, clips: Clips, idx: np.ndarray, head: str):
        self.clips, self.head = clips, head
        counts = Counter(clips.word[idx])
        self.words = [w for w, n in counts.items() if n >= WORD_MIN_CLIPS]
        number = {w: i for i, w in enumerate(self.words)}
        self.word = np.array([number.get(w, -1) for w in clips.word])
        weight = np.array([counts[w] ** -0.5 for w in clips.word[idx]])
        weight *= np.where(np.isin(clips.word[idx], list(DRILL_WORDS)), DRILL_WEIGHT, 1)
        labels = clips.label[idx]
        self.by_class = [idx[labels == c] for c in range(len(CLASSES[head]))]
        self.odds = [np.cumsum(weight[labels == c]) / weight[labels == c].sum() for c in range(len(CLASSES[head]))]
        self.share = np.array(SHARE[head]) / sum(SHARE[head])

    def batch(self, rng: np.random.Generator) -> tuple[np.ndarray, ...]:
        c = rng.choice(len(self.share), BATCH, p=self.share)
        idx = np.array([self.by_class[k][min(len(self.by_class[k]) - 1, np.searchsorted(self.odds[k], rng.random()))] for k in c])
        steps, peak, other = cut(self.clips, idx, self.head, SPARE), self.clips.peak[idx], rng.permutation(BATCH)
        spliced, after = rng.random(BATCH) < SPLICED, rng.integers(*SPLICE_AFTER, BATCH)
        first, last = np.zeros(BATCH, np.float32), np.full(BATCH, FRAMES, np.float32)
        if self.head == "onset":
            last[spliced] = LEAD[self.head] + after[spliced]
        else:
            first[spliced] = LEAD[self.head] - after[spliced]
        return steps, peak, steps[other], peak[other], first, last, c, np.where(spliced, -1, self.word[idx])


def ready_batches(sampler: Sampler, seed: int) -> queue.Queue:
    """Several readers keep a few batches ready: the disk is slower than the GPU."""
    ready: queue.Queue = queue.Queue(READY_BATCHES)

    def read(k: int) -> None:
        rng = np.random.default_rng((seed, k))
        while True:
            ready.put(sampler.batch(rng))

    for k in range(READERS):
        threading.Thread(target=read, args=(k,), daemon=True).start()
    return ready


def recall(p: np.ndarray, y: np.ndarray) -> np.ndarray:
    return np.array([(p[y == c].argmax(1) == c).mean() for c in range(p.shape[1])])


def train(clips: Clips, head: str, steps: int, seed: int, out: str) -> None:
    idx = np.flatnonzero((clips.bucket < 8) & (clips.words_for == WORDS_FOR["training"]))
    choose = {name: np.flatnonzero((clips.bucket == 8) & (clips.words_for == WORDS_FOR[part])) for name, part in (("known words", "training"), ("new words", "choose"))}
    print(f"{head}: {len(idx)} training clips " + " ".join(f"{c}:{(clips.label[idx] == i).sum()}" for i, c in enumerate(CLASSES[head])), flush=True)
    sampler = Sampler(clips, idx, head)
    net = Net(head, len(sampler.words))
    rate = optim.join_schedules([optim.linear_schedule(1e-4, LEARNING_RATE, WARM_UP), optim.cosine_decay(LEARNING_RATE, steps - WARM_UP, 1e-5)], [WARM_UP])
    optimizer = optim.AdamW(learning_rate=rate, weight_decay=WEIGHT_DECAY)

    def loss_fn(model, x, sound, word):
        sounds, words = model(x)
        known = word >= 0
        naming = nn.losses.cross_entropy(words, mx.maximum(word, 0), reduction="none") * known
        return nn.losses.cross_entropy(sounds, sound, label_smoothing=SMOOTHING, reduction="mean") + WORD_TASK * naming.mean()

    state = [net.state, optimizer.state, mx.random.state]

    @partial(mx.compile, inputs=state, outputs=state)
    def step(x, sound, word):
        loss, grads = nn.value_and_grad(net, loss_fn)(net, x, sound, word)
        optimizer.update(net, grads)
        return loss

    def check(model) -> str:
        """Share of clips heard right, averaged over the classes, for people the network has not heard."""
        parts = []
        for name, clips_of in choose.items():
            r = recall(predict(model, clips, clips_of, head), clips.label[clips_of])
            parts.append(f"| {name} {100 * r.mean():.1f} (" + " ".join(f"{c}:{100 * v:.0f}" for c, v in zip(CLASSES[head], r)) + ")")
        return " ".join(parts)

    ready, average, total, broken, began = ready_batches(sampler, seed), None, 0.0, 0, time.time()
    for i in range(1, steps + 1):
        *sound_in, sound, word = map(mx.array, ready.get())
        # The pictures are finished before the network sees them. Computed together with the training step, about one batch
        # in a thousand came back from the GPU as nan, although the same pictures made on their own never did.
        x = augment(*sound_in, LEAD[head], *EDGE_ERROR[head])
        usable = mx.isfinite(x)
        x = mx.where(usable, x, LOWEST)
        whole = usable.all()
        mx.eval(x, whole)
        broken += not whole.item()
        loss = step(x, sound, word)
        mx.eval(state, loss)
        if not np.isfinite(loss.item()):
            raise FloatingPointError(f"The loss is {loss.item()} at step {i}: training cannot recover, start again")
        total += loss.item()
        if i % AVERAGE_EVERY == 0 and i > steps * AVERAGE_FROM:
            now = {k: np.array(v) for k, v in tree_flatten(net.parameters())}
            average = now if average is None else {k: average[k] * AVERAGE_KEEP + v * (1 - AVERAGE_KEEP) for k, v in now.items()}
        if i % 1000 == 0:
            print(f"step {i} {time.time() - began:.0f}s loss {total / 1000:.3f} repaired batches {broken}", check(net), flush=True)
            total = 0.0
            if average is not None:
                np.savez(out, **folded(average))
    net.load_weights([(k, mx.array(v)) for k, v in average.items()])
    print("averaged:", check(net))


def main() -> None:
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("data_dir")
    args.add_argument("head", choices=CLASSES)
    args.add_argument("out_dir")
    args.add_argument("--steps", type=int)
    args.add_argument("--seed", type=int, default=1)
    a = args.parse_args()
    mx.set_cache_limit(CACHE_BYTES)
    mx.random.seed(a.seed)
    os.makedirs(a.out_dir, exist_ok=True)
    train(load(a.data_dir, a.head), a.head, a.steps or STEPS[a.head], a.seed, f"{a.out_dir}/{a.head}.npz")


if __name__ == "__main__":
    main()
