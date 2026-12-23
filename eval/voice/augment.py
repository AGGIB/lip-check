"""What a phone, a room and another throat do to a word: random damage to training spectrograms, on the GPU."""
from functools import partial

import mlx.core as mx

from clips import BANDS

FRAMES = 64
#: Spare rows on both sides of the window, so that a word can be moved and stretched without running out of sound.
SPARE = 10
FLOOR_DB, DB_PER_UNIT, PEAK_AT, LOWEST, HIGHEST = -90.0, 20.0, 1.5, -1.5, 2.0


def to_units(db: mx.array, peak: mx.array) -> mx.array:
    """Relative to the word's loudest level: the network hears shape, not how close the phone is. As in soundModel.ts."""
    return mx.clip((db - peak[:, None, None]) / DB_PER_UNIT + PEAK_AT, LOWEST, HIGHEST)


def _to_db(steps: mx.array) -> mx.array:
    return steps.astype(mx.float32) / 2 + FLOOR_DB


def _power(db: mx.array) -> mx.array:
    return mx.power(10.0, db / 10)


def _resample(x: mx.array, at: mx.array, axis: int) -> mx.array:
    """Reads x (clips, rows, bands) at fractional positions `at` (clips, positions) along rows (1) or bands (2)."""
    at = mx.clip(at, 0, x.shape[axis] - 1.001)
    low = mx.floor(at).astype(mx.int32)
    share = mx.expand_dims(at - low, 3 - axis)
    take = lambda i: mx.take_along_axis(x, mx.expand_dims(i, 3 - axis), axis)
    return take(low) * (1 - share) + take(low + 1) * share


def _sometimes(chance: float, n: int) -> mx.array:
    return mx.random.uniform(0, 1, (n, 1)) < chance


def _echo(power: mx.array) -> mx.array:
    """A room: part of the energy leaks into the rows that follow."""
    n = len(power)
    decay = mx.where(_sometimes(0.2, n), mx.random.uniform(0.1, 0.6, (n, 1)), 0.0)
    tail, rows = mx.zeros_like(power[:, 0]), []
    for i in range(power.shape[1]):
        rows.append(tail)
        tail = (tail + power[:, i]) * decay
    return power + mx.random.uniform(0.02, 0.25, (n, 1, 1)) * mx.stack(rows, 1)


def _microphone(power: mx.array) -> mx.array:
    """Every microphone has its own colour: a smooth curve over the bands plus a tilt."""
    n, bands = len(power), mx.arange(BANDS)[None].astype(mx.float32)
    knots = 7
    curve = _resample(mx.random.normal((n, 1, knots)) * 1.8, mx.broadcast_to(bands * (knots - 1) / (BANDS - 1), (n, BANDS)), 2)
    tilt = mx.random.normal((n, 1, 1)) * 2.4 * mx.linspace(-1, 1, BANDS)
    return power * _power(curve + tilt)


def _noise(power: mx.array, peak: mx.array, voices: mx.array) -> mx.array:
    """Steady noise under every word and, under every tenth, another person talking. `voices` is relative to its peak."""
    n = len(power)
    level = peak[:, None, None] - mx.random.uniform(13, 65, (n, 1, 1))
    slope = mx.linspace(6, -8, BANDS) * mx.random.uniform(0, 1.5, (n, 1, 1))
    steady = _power(level + slope + mx.random.normal(power.shape) * 3.5)
    talk = _power(voices + (peak - mx.random.uniform(12, 30, (n,)))[:, None, None])
    return power + steady + _sometimes(0.1, n)[:, :, None] * talk


def _hide_strips(x: mx.array) -> mx.array:
    """Hides a strip of pitch and a strip of time, so that no single cue is enough."""
    n, mean = len(x), x.mean((1, 2), keepdims=True)
    for axis, longest, chance in ((2, BANDS, 0.5), (1, 40, 0.4)):
        first = mx.random.uniform(0, longest, (n, 1))
        width = mx.random.uniform(0, 6, (n, 1)) * _sometimes(chance, n)
        at = mx.arange(x.shape[axis])[None]
        x = mx.where(mx.expand_dims((at >= first) & (at < first + width), 3 - axis), mean, x)
    return x


@partial(mx.compile, inputs=mx.random.state, outputs=mx.random.state)
def augment(steps, peak, other_steps, other_peak, keep_from, keep_to, lead, edge_from, edge_to, heard_to, room_goes_on):
    """`steps`: half-dB bytes, FRAMES + 2 * SPARE rows. `other_*`: somebody else's word for every clip.

    Rows outside [keep_from, keep_to) are replaced by the other word. The result is a word that does not exist, so the
    network has to listen to the sound itself instead of recognising the word ("vell" is a V, though nobody says it).

    From row `heard_to` on there is no word yet: the app answers while the learner is still speaking, and the rest of the
    recording does not exist. Where `room_goes_on`, the word has stopped but the room is still heard.
    """
    n = len(steps)
    rows = mx.arange(FRAMES)[None].astype(mx.float32)
    bands = mx.arange(BANDS)[None].astype(mx.float32)
    voices = _to_db(other_steps)[:, SPARE : SPARE + FRAMES] - other_peak[:, None, None]

    speed = mx.exp(mx.random.normal((n, 1)) * 0.06)
    misplaced = mx.random.uniform(edge_from, edge_to, (n, 1))
    db = _resample(_to_db(steps), SPARE + lead + misplaced + (rows - lead) * speed, 1)
    kept = (rows >= keep_from[:, None]) & (rows < keep_to[:, None])
    there = (rows < heard_to[:, None])[:, :, None]
    db = mx.where(there, mx.where(kept[:, :, None], db, voices + peak[:, None, None]), FLOOR_DB)
    # Longer and shorter throats: the bands slide, the high ones a little more.
    db = _resample(db, bands + mx.random.normal((n, 1)) * 0.4 + mx.random.normal((n, 1)) * 0.02 * (bands - BANDS / 2), 2)
    power = _noise(_microphone(_echo(_power(db))), peak, voices)
    x = _hide_strips(to_units(10 * mx.log10(power + 1e-9), peak + mx.random.normal((n,)) * 2))
    return mx.where(there | room_goes_on[:, None, None], x, LOWEST)
