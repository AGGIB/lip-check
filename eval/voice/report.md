# Listening model: results

How often the app tells a learner the truth about one sound. All exams run the app's own `hear` and `decide`; how to
reproduce them is in [`../README.md`](../README.md#listening), the terms are explained in
[`calibration.md`](calibration.md#reading-the-numbers).

**Balanced accuracy** is the number to quote. Half of it is right words passed as clean, half is mistakes caught, each
mistake and each sound counting the same. "Almost", "another word" and speech that was not detected count as failures.

| Exam, sound only | Balanced |
|---|--:|
| Drill words and the real words they turn into (unheard people) | **84.7 %** |
| Words of the first exam (unheard people) | **82.3 %** |
| Every drill word and mistake, non-words included (macOS voices) | **85.7 %** |
| Words nobody said in training (unheard people) | **70.2 %** |

The previous model scored about 73 % on the first exam, the present one 83.6 % counted the same way (from the published
table, detected speech only).

This model met the exam speakers and the unseen words once, after the network, the calibration and the thresholds were
frozen. The previous model had been examined on the same speakers, with the first exam's words only.
The macOS voices were looked at while choosing, so that row is a little flattering.

## 1. Volunteers the model has not heard

10 % of the speakers. A native word that starts or ends with the substitute sound stands in for the mistake.

### Drill words and what they turn into

982 people. *think, sink, tin, free, west, vest, best* and so on: what the app asks for. Spanish H is missing because no
recordings of its mistake exist among these words.

| Sound | Right word passed | Right word blamed | Mistake caught | Mistake passed | **Balanced** | Exact | Definite verdicts |
|---|--:|--:|--:|--:|--:|--:|--:|
| W | 90 | 2 | 86 | 5 | **88.0** | 88 | 91 |
| V | 83 | 9 | 82 | 7 | **82.5** | 80 | 90 |
| TH | 89 | 4 | 68 | 21 | **78.2** | 77 | 91 |
| B | 90 | 2 | 84 | 6 | **87.0** | 87 | 91 |
| O | 86 | 3 | 89 | 1 | **87.6** | 88 | 90 |
| **mean** | 88 | 4 | 82 | 8 | **84.7** | 84 | 91 |

### Words of the first exam

1,846 people. The model learned these words from other people.

| Sound | Right word passed | Right word blamed | Mistake caught | Mistake passed | **Balanced** | Exact | Definite verdicts |
|---|--:|--:|--:|--:|--:|--:|--:|
| W | 85 | 4 | 83 | 6 | **84.3** | 84 | 89 |
| V | 79 | 9 | 76 | 8 | **77.6** | 74 | 86 |
| TH | 84 | 7 | 76 | 9 | **79.8** | 77 | 88 |
| B | 84 | 6 | 80 | 12 | **82.0** | 82 | 91 |
| H | 84 | 5 | 88 | 6 | **85.8** | 86 | 91 |
| O | 86 | 8 | 83 | 8 | **84.4** | 84 | 93 |
| **mean** | 84 | 6 | 81 | 8 | **82.3** | 81 | 90 |

### Words nobody said in training

938 people, whole word families kept out of training. This is the hardest part and the best guide to how much the model
hears the *sound* rather than knows the *word*. On the speakers used for choosing, with other words, the same measure
gave 79.2 %, so it depends a lot on which words are drawn.

| Sound | Right word passed | Right word blamed | Mistake caught | Mistake passed | **Balanced** | Exact | Definite verdicts |
|---|--:|--:|--:|--:|--:|--:|--:|
| W | 78 | 9 | 61 | 21 | **69.9** | 70 | 85 |
| V | 56 | 31 | 66 | 18 | **61.2** | 57 | 85 |
| TH | 84 | 5 | 79 | 8 | **81.4** | 78 | 88 |
| B | 74 | 12 | 60 | 31 | **67.1** | 67 | 88 |
| H | 87 | 6 | 53 | 35 | **70.0** | 70 | 90 |
| O | 75 | 8 | 68 | 14 | **71.6** | 72 | 83 |
| **mean** | 76 | 12 | 64 | 21 | **70.2** | 69 | 87 |

### What exactly was said to them

First exam, detected speech. "Right kind" is the share where the named mistake is the one that was made. `OTHER` is a
word with none of these sounds.

```
sound  said     n   clean almost mistake (right kind) another-word
W      W      425    88%     4%     4%     0%           5%
W      V      336     6%     4%    85%    85%           5%
W      OTHER  708    20%     3%    11%     0%          67%
V      V      336    81%     6%     9%     0%           3%
V      W      425     3%     4%    89%    81%           4%
V      B      366    13%    15%    67%    59%           5%
V      OTHER  708     7%     6%    35%     0%          51%
TH     TH     270    84%     4%     7%     0%           4%
TH     S      362     6%     4%    88%    81%           3%
TH     T      301    10%     5%    76%    69%           9%
TH     F      320    11%    13%    68%    63%           8%
TH     OTHER  708    14%     6%    12%     0%          68%
B      B      285    85%     6%     6%     0%           4%
B      V      336    13%     4%    82%    82%           2%
B      OTHER  503    47%     5%     4%     0%          45%
H      VOW    390    84%     5%     5%     0%           6%
H      HX     101     6%     4%    88%    88%           2%
H      OTHER  503    47%     5%    16%     0%          31%
O      O      435    86%     3%     9%     0%           3%
O      A      362     8%     6%    84%    84%           2%
O      OTHER  266    12%     2%    18%     0%          68%
```

## 2. Single words by macOS voices

1,650 recordings. Synthetic voices are cleaner than a phone recording, but these are the only non-words
(*vell*, *tink*, *jola*) we have.

| Sound | Right word passed | Right word blamed | Mistake caught | Mistake passed | **Balanced** | Exact | Definite verdicts |
|---|--:|--:|--:|--:|--:|--:|--:|
| W | 100 | 0 | 92 | 4 | **96.0** | 96 | 98 |
| V | 93 | 4 | 74 | 16 | **83.4** | 82 | 94 |
| TH | 66 | 16 | 72 | 14 | **68.9** | 67 | 84 |
| B | 98 | 1 | 97 | 1 | **97.3** | 97 | 98 |
| H | 96 | 0 | 51 | 10 | **73.3** | 73 | 78 |
| O | 100 | 0 | 90 | 7 | **95.0** | 95 | 98 |
| **mean** | 92 | 4 | 79 | 9 | **85.7** | 85 | 92 |

```
sound  said      n   clean almost mistake (right kind) another-word
W      right   125   100%     0%     0%     0%           0%
W      wAsV    125     4%     4%    92%    92%           0%
V      right   125    93%     3%     4%     0%           0%
V      vAsW    100     0%     0%   100%   100%           0%
V      vAsB    125    33%    16%    48%    42%           3%
TH     right   125    66%     8%    16%     0%          10%
TH     thAsS   100     1%    11%    87%    87%           1%
TH     thAsT   125    21%     0%    78%    71%           2%
TH     thAsF   125    22%    15%    52%    47%          11%
B      right    90    98%     1%     1%     0%           0%
B      bAsV    125     1%     2%    97%    97%           0%
H      right    90    96%     4%     0%     0%           0%
H      hAsX     90    10%     4%    51%    51%          34%
O      right    90   100%     0%     0%     0%           0%
O      oAsA     90     7%     3%    90%    90%           0%
```

## 3. Ear and lips together (GRID)

Four people filmed and recorded at once, words cut out of fluent sentences. "Opposite" means a mistake
called clean or a clean word called a mistake.

| Drill and what was said | n | Ear only: right | opposite | Ear and lips: right | opposite |
|---|---|---|---|---|---|
| en-think ok | 30 | 57 % | 30 % | 57 % | 30 % |
| en-think thAsF | 29 | 41 % | 28 % | 41 % | 28 % |
| en-think thAsS | 100 | 92 % | 1 % | 92 % | 1 % |
| en-very ok | 25 | 72 % | 4 % | 76 % | 4 % |
| en-very vAsW | 216 | 43 % | 34 % | 42 % | 29 % |
| en-well ok | 216 | 50 % | 27 % | 54 % | 25 % |
| en-well wAsV | 25 | 80 % | 4 % | 80 % | 4 % |

Words cut from fluent speech are harder than the single words the app asks for, and four people are few. Against the
previous model *fink* is caught more often (it was 21 %) and a right *three* passes less often (it was 80 %).

## What this means

- *Fink* for *think* is now heard: 68 % on the first exam against 2 % before. The price is a right TH blamed more
  often by weaker recordings: 16 % on macOS voices, 30 % on words cut from GRID sentences, 4 to 7 % on volunteers.
- On new words V is the weakest sound: a right V passes in 56 % of cases. Few such words exist, so the figure is rough.
- The app checks one sound, not the whole word. In the H and Spanish V drills almost half of unrelated words pass as clean.
- No learner with a real accent has been recorded yet. This matters most, and no exam here replaces it.
- 90 % is not reached on any exam. When the app does give a definite verdict on drill words, it is right in 93 % of cases.

## Size and speed

The model file is 0.74 MB compressed (it was 0.31 MB) and takes about 26 ms per word on a laptop. It was not timed on a phone.

## A model trained on everybody

An earlier network was also trained on all the volunteers. It passed *sink* for *think* far more often on the macOS
voices, and there were no unheard volunteers left to check it on, so it was rejected. The app keeps the model trained on 80 %.
