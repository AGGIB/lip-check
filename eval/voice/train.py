#!/usr/bin/env python3
"""Trains the on-device sound classifiers: which consonant a word starts with, and which vowel it ends with.

Needs `pip install mlx numpy` (local, free). Input: the spectrograms and speech spans written by fetchWords.ts and
spans.ts. Speakers are split by a hash of their id: 80 % train, 10 % choose, 10 % test. A fifth of the word
families is not trained on either (clips.py), to see how the network does on words it does not know. The test speakers
are never looked at here.

Usage:  python train.py DATA_DIR HEAD OUT_DIR [--steps N] [--seed N] [--start MODEL.json]     HEAD = onset | ending
        --start goes on from the model the app has now, to teach it more sounds in a third of the time.
"""
import argparse
import base64
import json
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
from clips import ACCENT_WORDS, CLASSES, CLIP_ROWS, PEAK_PERCENTILE, WORDS_FOR, Clips, load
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
#: For a model that goes on from a finished one. It has no head for naming words, so the second task is left out.
START_STEPS, START_LEARNING_RATE, START_BATCHES = 9000, 1e-3, 6
#: Weight of the second task, naming the word. Only words said by enough people take part.
WORD_TASK, WORD_MIN_CLIPS = 0.3, 20
#: Share of words that go on as somebody else's word after this many rows.
SPLICED, SPLICE_AFTER = {"onset": 0.25, "ending": 0.15}, {"onset": (10, 30), "ending": (12, 30)}
#: Russian has none of these sounds. They go on in Russian more often, otherwise the network could learn that a word with
#: a Russian accent never starts with a right W or TH, and blame a learner who said it well.
NOT_RUSSIAN, SPLICED_NOT_RUSSIAN = ("W", "TH", "SB"), 0.35
#: How often the other word is in the other language: Russian after English or Spanish, and the other way round.
OTHER_LANGUAGE = 0.6
#: Share of words that are heard only up to here (in rows after the start): the app answers 200 to 480 ms after the start,
#: before the word is over. In some of them the room is heard after that, in the others there is nothing.
UNFINISHED, UNFINISHED_AFTER, ROOM_GOES_ON = {"onset": 0.35, "ending": 0.0}, (20, 49), 0.3
#: The words of the drills and their look-alikes come this much more often than other words.
DRILL_WEIGHT = 3
#: The English ones are drawn at least this often each, as a share of everything, as far as their recordings allow: the second
#: number is the most for one recording. Ten times more people recorded "think" than "sink" and twice as many "three" as
#: "tree". Drawn like that, whatever goes on with "-ree" is "three" to the network, however it starts.
TWIN_SHARE, TWIN_REPEATS = 0.004, 2.3e-5
TWIN_SOUNDS = ("W", "V", "TH", "S", "F", "T", "B")
#: Share of Russian words in each class that has them.
ACCENT_SHARE = {"T": 0.35, "S": 0.3, "F": 0.25, "V": 0.3, "B": 0.25, "HX": 0.25, "VOW": 0.12, "OTHER": 0.12}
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


def unpack(text: str, shape: tuple[int, ...]) -> mx.array:
    """The other way round of `pack` in export.py."""
    scale, data = text.split(":")
    return mx.array(np.frombuffer(base64.b64decode(data), np.int8).astype(np.float32) * float(scale)).reshape(shape)


def go_on_from(net: Net, layers: dict, x: mx.array) -> None:
    """Puts a finished model back into the training network. The normalisation was multiplied into its convolutions, so
    each one is measured again on the pictures `x` and undone: the network answers exactly like the finished model."""
    x = halved = x[..., None]
    for i, (conv, norm) in enumerate(zip(net.convs, net.norms)):
        conv.weight = unpack(layers[f"c{i + 1}w"], conv.weight.shape)
        y, bias = conv(x), unpack(layers[f"c{i + 1}b"], norm.bias.shape)
        norm.running_mean, norm.running_var = y.mean((0, 1, 2)), y.var((0, 1, 2))
        norm.weight, norm.bias = mx.sqrt(norm.running_var + norm.eps), bias + norm.running_mean
        x = nn.relu(y + bias + halved if i % 3 == 2 else y + bias)
        halved = x if i % 3 == 0 else halved
        mx.eval(x, halved, conv.parameters(), norm.state)
    for name in ("d1", "d2"):
        dense = net[name]
        dense.weight, dense.bias = unpack(layers[f"{name}w"], dense.weight.shape), unpack(layers[f"{name}b"], dense.bias.shape)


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
        weight *= np.where(np.isin(clips.word[idx], list(DRILL_WORDS | ACCENT_WORDS)), DRILL_WEIGHT, 1)
        labels, self.russian = clips.label[idx], clips.lang == "ru"
        for c, share in ((CLASSES[head].index(name), share) for name, share in ACCENT_SHARE.items() if name in CLASSES[head]):
            accent = (labels == c) & self.russian[idx]
            if accent.any():
                weight[accent] *= share / (1 - share) * weight[(labels == c) & ~accent].sum() / weight[accent].sum()
        self.share = np.array(SHARE[head]) / sum(SHARE[head])
        self.by_class = [idx[labels == c] for c in range(len(CLASSES[head]))]
        weights = [weight[labels == c] * self.share[c] / weight[labels == c].sum() for c in range(len(CLASSES[head]))]
        if head == "onset":
            for name in TWIN_SOUNDS:
                c = CLASSES[head].index(name)
                weights[c] = self._raise_twins(weights[c], self.by_class[c])
        self.odds = [np.cumsum(w) / w.sum() for w in weights]
        self.spliced = np.array([SPLICED_NOT_RUSSIAN if head == "onset" and name in NOT_RUSSIAN else SPLICED[head] for name in CLASSES[head]])

    def _raise_twins(self, weight: np.ndarray, idx: np.ndarray) -> np.ndarray:
        """See TWIN_SHARE. `weight` is the share of every clip of one class; the other words make room."""
        raised, words = np.zeros(len(idx)), np.where(self.clips.lang[idx] == "es", "", self.clips.word[idx])
        for word in DRILL_WORDS | ACCENT_WORDS:
            here = words == word
            wanted = min(TWIN_SHARE, here.sum() * TWIN_REPEATS)
            if weight[here].sum() < wanted:
                raised[here] = wanted / here.sum()
        rest = np.where(raised > 0, 0, weight)
        return raised + rest * (weight.sum() - raised.sum()) / rest.sum()

    def _others(self, rng: np.random.Generator, idx: np.ndarray) -> np.ndarray:
        """For every clip the position of the word it may go on as."""
        other, russian = rng.permutation(BATCH), self.russian[idx]
        for i in np.flatnonzero(rng.random(BATCH) < OTHER_LANGUAGE):
            foreign = np.flatnonzero(russian != russian[i])
            if len(foreign):
                other[i] = rng.choice(foreign)
        return other

    def _peak_so_far(self, steps: np.ndarray, rows: int) -> float:
        """How loud the first `rows` rows of the word are, like `peak_levels`: the rest was not said yet."""
        first = SPARE + LEAD[self.head]
        heard = np.sort(steps[first : first + rows], axis=None)
        return heard[int(PEAK_PERCENTILE * (len(heard) - 1))] / 2 - 90

    def batch(self, rng: np.random.Generator) -> tuple[np.ndarray, ...]:
        c = rng.choice(len(self.share), BATCH, p=self.share)
        idx = np.array([self.by_class[k][min(len(self.by_class[k]) - 1, np.searchsorted(self.odds[k], rng.random()))] for k in c])
        steps, peak, other = cut(self.clips, idx, self.head, SPARE), self.clips.peak[idx], self._others(rng, idx)
        spliced, after = rng.random(BATCH) < self.spliced[c], rng.integers(*SPLICE_AFTER[self.head], BATCH)
        first, last = np.zeros(BATCH, np.float32), np.full(BATCH, FRAMES, np.float32)
        if self.head == "onset":
            last[spliced] = LEAD[self.head] + after[spliced]
        else:
            first[spliced] = LEAD[self.head] - after[spliced]
        other_steps, other_peak, heard_to = steps[other], peak[other], np.full(BATCH, FRAMES, np.float32)
        for i in np.flatnonzero(rng.random(BATCH) < UNFINISHED[self.head]):
            rows = int(rng.integers(*UNFINISHED_AFTER))
            heard_to[i] = LEAD[self.head] + rows
            peak[i] = self._peak_so_far(steps[i], min(rows, self.clips.end[idx[i]] - self.clips.start[idx[i]]))
        room_goes_on = rng.random(BATCH) < ROOM_GOES_ON
        return steps, peak, other_steps, other_peak, first, last, heard_to, room_goes_on, c, np.where(spliced, -1, self.word[idx])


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
    """Share of clips heard right in every class; nan where there are none."""
    return np.array([(p[y == c].argmax(1) == c).mean() if (y == c).any() else np.nan for c in range(p.shape[1])])


def pictures(batch: tuple[np.ndarray, ...], head: str) -> tuple[mx.array, mx.array]:
    """What the network sees of a batch, and whether every number in it is usable."""
    *words_in, heard_to, room_goes_on = map(mx.array, batch[:-2])
    x = augment(*words_in, LEAD[head], *EDGE_ERROR[head], heard_to, room_goes_on)
    usable = mx.isfinite(x)
    x, whole = mx.where(usable, x, LOWEST), usable.all()
    mx.eval(x, whole)
    return x, whole


def train(clips: Clips, head: str, steps: int, seed: int, out: str, start: dict | None = None) -> None:
    idx = np.flatnonzero((clips.bucket < 8) & (clips.words_for == WORDS_FOR["training"]))
    russian, people = clips.lang == "ru", clips.bucket == 8
    choose = {
        "known words": np.flatnonzero(people & ~russian & (clips.words_for == WORDS_FOR["training"])),
        "new words": np.flatnonzero(people & ~russian & (clips.words_for == WORDS_FOR["choose"])),
        "Russian": np.flatnonzero(people & russian & (clips.words_for != WORDS_FOR["test"])),
    }
    choose = {name: clips_of for name, clips_of in choose.items() if len(clips_of)}
    print(f"{head}: {len(idx)} training clips " + " ".join(f"{c}:{(clips.label[idx] == i).sum()}" for i, c in enumerate(CLASSES[head])), flush=True)
    sampler = Sampler(clips, idx, head)
    net = Net(head, len(sampler.words))
    if start:
        rng = np.random.default_rng((seed, READERS))
        go_on_from(net, start, mx.concatenate([pictures(sampler.batch(rng), head)[0] for _ in range(START_BATCHES)]))
    top, word_task = (START_LEARNING_RATE, 0) if start else (LEARNING_RATE, WORD_TASK)
    rate = optim.join_schedules([optim.linear_schedule(1e-4, top, WARM_UP), optim.cosine_decay(top, steps - WARM_UP, 1e-5)], [WARM_UP])
    optimizer = optim.AdamW(learning_rate=rate, weight_decay=WEIGHT_DECAY)

    def loss_fn(model, x, sound, word):
        sounds, words = model(x)
        known = word >= 0
        naming = nn.losses.cross_entropy(words, mx.maximum(word, 0), reduction="none") * known
        return nn.losses.cross_entropy(sounds, sound, label_smoothing=SMOOTHING, reduction="mean") + word_task * naming.mean()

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
            parts.append(f"| {name} {100 * np.nanmean(r):.1f} (" + " ".join(f"{c}:{100 * v:.0f}" for c, v in zip(CLASSES[head], r) if v == v) + ")")
        return " ".join(parts)

    if start:
        print("before:", check(net), flush=True)
    ready, average, total, broken, began = ready_batches(sampler, seed), None, 0.0, 0, time.time()
    for i in range(1, steps + 1):
        batch = ready.get()
        # The pictures are finished before the network sees them. Computed together with the training step, about one batch
        # in a thousand came back from the GPU as nan, although the same pictures made on their own never did.
        x, whole = pictures(batch, head)
        broken += not whole.item()
        loss = step(x, *map(mx.array, batch[-2:]))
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
    args.add_argument("--start")
    a = args.parse_args()
    mx.set_cache_limit(CACHE_BYTES)
    mx.random.seed(a.seed)
    os.makedirs(a.out_dir, exist_ok=True)
    start = json.load(open(a.start))["heads"][a.head] if a.start else None
    train(load(a.data_dir, a.head), a.head, a.steps or (START_STEPS if start else STEPS[a.head]), a.seed, f"{a.out_dir}/{a.head}.npz", start)


if __name__ == "__main__":
    main()
