# Listening model: results

The columns are what a learner would be told: "clean", "almost", "mistake", or "another word". "Right kind" is the share
where the named mistake is the one that was made. All exams run the app's own `hear` and `decide`; how to reproduce them
is in [`../README.md`](../README.md#listening).

All three exams test the model in the app, `src/voice/voiceModel.json`. It learned from 80 % of the volunteers, so the
other 20 % are still strangers to it.

## 1. Volunteers the model has not heard

Sound only, 10 % of the speakers, heard once after all settings were fixed. A native word that starts or
ends with the substitute sound stands in for the mistake. `OTHER` is a word with none of these sounds.

```
sound  said     n   clean almost mistake (right kind) another-word
W      W      425    85%     5%     3%     0%           7%
W      V      336     6%     7%    74%    74%          13%
W      OTHER  708    23%     7%    16%     0%          55%
V      V      336    74%    17%     8%     0%           1%
V      W      425     4%    11%    84%    78%           1%
V      B      366    13%    25%    60%    49%           2%
V      OTHER  708    26%    24%    32%     0%          18%
TH     TH     270    73%    16%     6%     0%           4%
TH     S      362     6%    13%    80%    75%           1%
TH     T      301    16%    20%    60%    54%           4%
TH     F      320    83%     8%     2%     0%           8%
TH     OTHER  708    23%    18%    17%     0%          42%
B      B      285    86%    12%     1%     0%           0%
B      V      336    18%    24%    58%    58%           0%
B      OTHER  503    61%    22%    11%     0%           7%
H      VOW    390    89%     6%     2%     0%           2%
H      HX     101    24%    14%    60%    60%           2%
H      OTHER  503    78%     8%     8%     0%           6%
O      O      435    80%    11%     8%     0%           2%
O      A      362     9%    16%    73%    73%           2%
O      OTHER  266    17%    10%    12%     0%          61%
```

## 2. Single words by macOS voices

Sound only. Every practice word and every mistake it can turn into. Synthetic voices are cleaner than a
phone recording, so the figures are probably optimistic.

```
sound  said      n   clean almost mistake (right kind) another-word
W      right   125    98%     1%     1%     0%           0%
W      wAsV    125     3%    16%    80%    80%           1%
V      right   125    76%    22%     2%     0%           0%
V      vAsW    100     0%     0%   100%   100%           0%
V      vAsB    125    46%    23%    30%    30%           1%
TH     right   125    98%     2%     0%     0%           0%
TH     thAsS   100    11%    39%    50%    50%           0%
TH     thAsT   125    20%    10%    70%    62%           0%
TH     thAsF   125    86%     3%     0%     0%          11%
B      right    90    98%     2%     0%     0%           0%
B      bAsV    125    16%    43%    41%    41%           0%
H      right    90   100%     0%     0%     0%           0%
H      hAsX     90     9%     4%    87%    87%           0%
O      right    90   100%     0%     0%     0%           0%
O      oAsA     90     7%     3%    90%    90%           0%
```

### Why the app does not use a model trained on everybody

The same network was also trained on all the volunteers (`train.py --final`). On this exam it called *sink*, *sank*,
*sick* and *sin* clean in 44 % of cases where a "think" word was asked for, against 11 % for the model above. That is
the mistake this app is about, and there are no unheard volunteers left to check such a model on, so it was rejected.
The choice was made after seeing this table, which makes the table itself slightly flattering.

## 3. Ear and lips together (GRID)

Four people filmed and recorded at once, words cut out of fluent sentences. "Opposite" means a mistake
called clean or a clean word called a mistake.

| Drill and what was said | n | Ear only: right | opposite | Ear and lips: right | opposite |
|---|---|---|---|---|---|
| en-think ok | 30 | 80 % | 0 % | 80 % | 3 % |
| en-think thAsF | 29 | 17 % | 41 % | 21 % | 38 % |
| en-think thAsS | 100 | 91 % | 6 % | 91 % | 6 % |
| en-very ok | 25 | 92 % | 4 % | 88 % | 4 % |
| en-very vAsW | 216 | 40 % | 30 % | 40 % | 28 % |
| en-well ok | 216 | 45 % | 30 % | 49 % | 29 % |
| en-well wAsV | 25 | 64 % | 0 % | 60 % | 0 % |

Words cut from fluent speech are harder than the single words the app asks for, and four people are few.

## What this means

- *Fink* for *think* is not heard. It is named only when the camera sees the lip on the teeth, and that is rare.
- *Berry* for *very* and a Russian v in Spanish words are caught only part of the time.
- The app checks one sound, not the whole word. In the V, H and Spanish V drills many unrelated words still pass as clean.
- No learner with a real accent has been recorded yet. This matters most, and no exam here replaces it.
