# Listening model: results

How often the app tells a learner the truth about one sound. All exams run the app's own `hear` and `decide`; how to
reproduce them is in [`../README.md`](../README.md#listening), the terms are explained in
[`calibration.md`](calibration.md#reading-the-numbers).

**Balanced accuracy** is the number to quote. Half of it is right words passed as clean, half is mistakes caught, each
mistake and each sound counting the same. "Almost", "another word" and speech that was not detected count as failures.

| Exam, sound only | Before | Now |
|---|--:|--:|
| Drill words and the real words they turn into (unheard people) | 84.7 % | **84.8 %** |
| Words of the first exam (unheard people) | 82.3 % | **82.1 %** |
| Every drill word and mistake, non-words included (macOS voices) | 85.7 % | **86.2 %** |
| Words nobody said in training (unheard people) | 70.2 % | **71.9 %** |
| A Russian *в* in place of W: called a mistake (unheard people) | 37 % | **72 %** |
| A Russian *в* where V is asked for: passed (unheard people) | 31 % | **69 %** |
| A Russian *т, с, з* or *ф* in place of TH: called a mistake, mean of the four (unheard people) | 61 % | **75 %** |

"Before" is the model of commit 32c2092. It had only heard English and Spanish, so a Russian *т* or *в* was new to it. This
one has also heard 50,000 Russian recordings, and a third of its training words stop after 200 to 490 ms, because the game
answers before the word is over. It met the test people once, after the network, the calibration and the thresholds were
frozen; the model before was measured on the same clips with the same scripts. The macOS voices were looked at while
choosing, so that row is a little flattering.

## 1. Russian sounds in place of English ones

Russian has no W and no TH. Russian words that start with the sound a learner puts there stand in for the mistake: *вест*
for *west*, *синк* for *think*. In %, before → **now**, people the model has not heard. "Almost" and "another word" make up
the rest of each hundred.

Words other people said in training:

| Exercise | They said | Words (people) | Passed as clean, 300 ms | Called a mistake, 300 ms | Passed, whole word | Called a mistake, whole word |
|---|---|--:|--:|--:|--:|--:|
| TH | т | 688 (61) | 21 → **13** | 42 → **56** | 19 → **12** | 42 → **58** |
| TH | с | 935 (78) | 7 → **5** | 81 → **87** | 7 → **4** | 82 → **90** |
| TH | з | 230 (38) | 7 → **4** | 53 → **77** | 7 → **2** | 56 → **77** |
| TH | ф | 341 (27) | 7 → **6** | 63 → **65** | 4 → **3** | 65 → **76** |
| W | в | 689 (58) | 28 → **12** | 30 → **68** | 22 → **9** | 37 → **72** |
| V | в (right) | 689 (58) | 24 → **64** | 40 → **12** | 31 → **69** | 32 → **10** |
| V | б | 392 (55) | 11 → **21** | 72 → **62** | 17 → **25** | 61 → **56** |

Words nobody said in training:

| Exercise | They said | Words (people) | Passed as clean, 300 ms | Called a mistake, 300 ms | Passed, whole word | Called a mistake, whole word |
|---|---|--:|--:|--:|--:|--:|
| TH | т | 174 (32) | 31 → **21** | 36 → **50** | 30 → **22** | 35 → **53** |
| TH | с | 153 (33) | 12 → **7** | 73 → **78** | 7 → **4** | 78 → **86** |
| TH | з | 138 (31) | 10 → **4** | 37 → **57** | 7 → **1** | 41 → **63** |
| W | в | 109 (39) | 30 → **14** | 32 → **66** | 21 → **7** | 44 → **69** |
| V | в (right) | 109 (39) | 24 → **65** | 47 → **9** | 37 → **70** | 29 → **6** |
| V | б | 53 (26) | 8 → **17** | 72 → **53** | 9 → **25** | 66 → **45** |

Still weak, on whole words of the first table: *три* for *three* passes in 56 % (83 % before). *Та, то, ту* are called a
mistake in 44 %, *ти, те* in 82 %. *Ва, во, вэ* at the W sign in 66 %, *ви, ве* in 88 %. A *б* in place of V, as in *berry*
for *very*, is caught less often than before.

One Russian macOS voice, Milena, read the drill words the way they would be written in Russian (*вест*, *синк*), one
recording each and outside the exams. On whole words 7 of her 9 *в* at the W sign are called a mistake (3 before), and 6 of
8 pass where V is asked for (2 before). At the TH sign she shows no progress: 6 of 15 mistakes are caught (7 before), and
*три, фри, финк, фик* and *тин* pass as clean.

## 2. Answers before the word is over

The game answers 300 to 480 ms after the start of the word. The same exams, cut after 300 and 400 ms. Endings are left
out of the first three, they are only judged when the word is over:

| First sounds only | 300 ms | 400 ms | Whole word |
|---|--:|--:|--:|
| Words of the first exam: balanced | 79.3 → **80.2** | 81.2 → **81.1** | 81.9 → **81.7** |
| Words of the first exam: right words blamed | 6.9 → **5.6** | 6.4 → **5.2** | 6.1 → **5.3** |
| Drill words and what they turn into: balanced | 83.7 → **83.2** | 83.6 → **83.9** | 83.9 → **84.2** |
| Drill words and what they turn into: right words blamed | 4.4 → **3.5** | 4.3 → **3.3** | 4.2 → **3.0** |
| Words nobody said in training: balanced | 67.3 → **68.9** | 69.1 → **70.9** | 69.9 → **71.9** |
| Words nobody said in training: right words blamed | 14.2 → **13.0** | 12.9 → **11.7** | 12.4 → **11.3** |
| Drill words and mistakes, macOS voices, all sounds: balanced | 81.6 → **83.5** | 85.3 → **86.0** | 85.7 → **86.2** |

Words of the drills and the real words they turn into, said by native speakers, one by one:

| Sign | They said | People | Passed as clean, 300 ms | Called a mistake, 300 ms | Passed, whole word | Called a mistake, whole word |
|---|---|--:|--:|--:|--:|--:|
| TH | three | 167 | 88 → **88** | 5 → **4** | 89 → **89** | 5 → **4** |
| TH | think | 144 | 92 → **95** | 0 → **0** | 92 → **95** | 0 → **0** |
| TH | thick | 44 | 82 → **82** | 11 → **11** | 84 → **80** | 11 → **11** |
| TH | thin | 93 | 87 → **86** | 6 → **6** | 87 → **87** | 5 → **5** |
| TH | thank | 69 | 87 → **91** | 4 → **1** | 88 → **91** | 3 → **0** |
| W | west | 13 | 85 → **77** | 8 → **8** | 85 → **77** | 15 → **8** |
| W | well | 143 | 83 → **85** | 3 → **3** | 84 → **85** | 3 → **3** |
| W | while | 159 | 91 → **91** | 3 → **2** | 91 → **87** | 3 → **2** |
| W | wine | 105 | 95 → **95** | 1 → **1** | 95 → **96** | 0 → **1** |
| V | very | 152 | 85 → **86** | 7 → **5** | 86 → **88** | 7 → **5** |
| V | vest | 19 | 53 → **53** | 26 → **16** | 68 → **68** | 16 → **5** |

| Sign | They said | People | Passed as clean, 300 ms | Called a mistake, 300 ms | Passed, whole word | Called a mistake, whole word |
|---|---|--:|--:|--:|--:|--:|
| TH | sink | 13 | 31 → **31** | 69 → **62** | 31 → **31** | 69 → **62** |
| TH | sick | 26 | 15 → **12** | 85 → **88** | 15 → **12** | 85 → **88** |
| TH | tin | 15 | 13 → **13** | 87 → **73** | 13 → **13** | 80 → **73** |
| TH | tank | 46 | 26 → **26** | 61 → **52** | 26 → **28** | 59 → **52** |
| TH | tree | 75 | 65 → **39** | 20 → **33** | 61 → **36** | 23 → **40** |
| TH | free | 107 | 22 → **21** | 61 → **53** | 20 → **21** | 61 → **57** |
| W | vest | 19 | 21 → **16** | 63 → **68** | 16 → **11** | 68 → **74** |
| W | very | 152 | 3 → **4** | 88 → **90** | 3 → **4** | 88 → **91** |
| V | west | 13 | 0 → **8** | 92 → **62** | 8 → **8** | 85 → **69** |
| V | wine | 105 | 1 → **2** | 93 → **95** | 0 → **1** | 93 → **95** |
| V | best | 151 | 7 → **6** | 81 → **81** | 13 → **13** | 73 → **79** |

Over the eleven right words, 1,108 recordings, 88 % pass after 300 ms, as before (87.5 → 88.4), and 3.4 % are blamed
instead of 4.4 %. Small rows move by one or two people: *sink* and *west* are 13 people each, *tin* 15. *Tree* passes in
39 % instead of 65 %. That is still too often to build a drill on it.

## 3. Volunteers the model has not heard

10 % of the speakers, whole words. A native word that starts or ends with the substitute sound stands in for the mistake.

### Drill words and what they turn into

982 people. *think, sink, tin, free, west, vest, best* and so on: what the app asks for. Spanish H is missing because no
recordings of its mistake exist among these words.

| Sound | Right word passed | Right word blamed | Mistake caught | Mistake passed | **Balanced** | Exact | Definite verdicts | Balanced before |
|---|--:|--:|--:|--:|--:|--:|--:|--:|
| W | 90 | 2 | 89 | 5 | **89.2** | 89 | 92 | 88.0 |
| V | 84 | 5 | 84 | 7 | **84.4** | 83 | 91 | 82.5 |
| TH | 89 | 3 | 64 | 21 | **76.6** | 76 | 89 | 78.2 |
| B | 88 | 2 | 85 | 4 | **86.4** | 86 | 90 | 87.0 |
| O | 86 | 3 | 89 | 1 | **87.6** | 88 | 90 | 87.6 |
| **mean** | 88 | 3 | 82 | 8 | **84.8** | 84 | 90 | 84.7 |

### Words of the first exam

1,846 people. The model learned these words from other people.

| Sound | Right word passed | Right word blamed | Mistake caught | Mistake passed | **Balanced** | Exact | Definite verdicts | Balanced before |
|---|--:|--:|--:|--:|--:|--:|--:|--:|
| W | 85 | 3 | 87 | 5 | **85.7** | 86 | 90 | 84.3 |
| V | 82 | 7 | 71 | 9 | **76.7** | 73 | 85 | 77.6 |
| TH | 87 | 6 | 71 | 11 | **79.0** | 76 | 87 | 79.8 |
| B | 86 | 6 | 77 | 10 | **81.7** | 82 | 90 | 82.0 |
| H | 86 | 4 | 85 | 7 | **85.3** | 85 | 91 | 85.8 |
| O | 86 | 8 | 83 | 8 | **84.4** | 84 | 93 | 84.4 |
| **mean** | 85 | 6 | 79 | 8 | **82.1** | 81 | 89 | 82.3 |

### Words nobody said in training

938 people, whole word families kept out of training. This is the hardest part and the best guide to how much the model
hears the *sound* rather than knows the *word*. On the speakers used for choosing, with other words, the same measure
gave 78.6 %, so it depends a lot on which words are drawn.

| Sound | Right word passed | Right word blamed | Mistake caught | Mistake passed | **Balanced** | Exact | Definite verdicts | Balanced before |
|---|--:|--:|--:|--:|--:|--:|--:|--:|
| W | 72 | 14 | 76 | 15 | **73.8** | 74 | 88 | 69.9 |
| V | 68 | 19 | 60 | 22 | **63.8** | 62 | 85 | 61.2 |
| TH | 86 | 3 | 76 | 10 | **81.2** | 79 | 88 | 81.4 |
| B | 70 | 14 | 60 | 23 | **65.0** | 65 | 84 | 67.1 |
| H | 87 | 6 | 65 | 21 | **75.8** | 76 | 89 | 70.0 |
| O | 75 | 8 | 68 | 14 | **71.6** | 72 | 83 | 71.6 |
| **mean** | 76 | 11 | 67 | 17 | **71.9** | 71 | 86 | 70.2 |

### What exactly was said to them

First exam, detected speech. "Right kind" is the share where the named mistake is the one that was made. `OTHER` is a
word with none of these sounds.

```
sound  said     n   clean almost mistake (right kind) another-word
W      W      425    88%     5%     3%     0%           4%
W      V      336     5%     2%    89%    89%           4%
W      OTHER  708    20%     4%    15%     0%          61%
V      V      336    84%     6%     7%     0%           3%
V      W      425     4%     9%    84%    75%           3%
V      B      366    15%    17%    62%    55%           6%
V      OTHER  708    11%     8%    30%     0%          50%
TH     TH     270    88%     4%     6%     0%           3%
TH     S      362     6%     4%    88%    85%           3%
TH     T      301    13%    11%    69%    59%           7%
TH     F      320    15%    15%    60%    52%          10%
TH     OTHER  708    15%     6%    12%     0%          67%
B      B      285    87%     5%     6%     0%           2%
B      V      336    10%     9%    79%    79%           2%
B      OTHER  503    49%     8%     6%     0%          38%
H      VOW    390    86%     4%     4%     0%           5%
H      HX     101     7%     5%    85%    85%           3%
H      OTHER  503    46%     7%    17%     0%          31%
O      O      435    86%     3%     9%     0%           3%
O      A      362     8%     6%    84%    84%           2%
O      OTHER  266    12%     2%    18%     0%          68%
```

## 4. Single words by macOS voices

1,550 recordings, some of them used in two drills, whole words. Synthetic voices are cleaner than a phone recording, but
these are the only non-words (*vell*, *tink*, *jola*) we have.

| Sound | Right word passed | Right word blamed | Mistake caught | Mistake passed | **Balanced** | Exact | Definite verdicts | Balanced before |
|---|--:|--:|--:|--:|--:|--:|--:|--:|
| W | 99 | 1 | 90 | 7 | **94.4** | 94 | 98 | 96.0 |
| V | 90 | 2 | 71 | 19 | **80.9** | 80 | 91 | 83.4 |
| TH | 76 | 11 | 67 | 20 | **71.6** | 68 | 87 | 68.9 |
| B | 99 | 1 | 86 | 6 | **92.2** | 92 | 96 | 97.3 |
| H | 93 | 2 | 73 | 3 | **83.3** | 83 | 86 | 73.3 |
| O | 100 | 0 | 90 | 7 | **95.0** | 95 | 98 | 95.0 |
| **mean** | 93 | 3 | 80 | 10 | **86.2** | 85 | 93 | 85.7 |

```
sound  said      n   clean almost mistake (right kind) another-word
W      right   125    99%     0%     1%     0%           0%
W      wAsV    125     7%     3%    90%    90%           0%
V      right   125    90%     8%     2%     0%           0%
V      vAsW    100     0%     2%    98%    98%           0%
V      vAsB    125    38%    18%    45%    40%           0%
TH     right   125    76%     7%    11%     0%           6%
TH     thAsS   100     4%     7%    88%    88%           1%
TH     thAsT   125    21%     2%    76%    63%           1%
TH     thAsF   125    34%    17%    38%    29%          11%
B      right    90    99%     0%     1%     0%           0%
B      bAsV    125     6%     9%    86%    86%           0%
H      right    90    93%     4%     2%     0%           0%
H      hAsX     90     3%     7%    73%    73%          17%
O      right    90   100%     0%     0%     0%           0%
O      oAsA     90     7%     3%    90%    90%           0%
```

The words of the game heard by the game's own live listener (`src/voice/liveEar.ts`), 25 voices each, before → **now**:

| Sign | They said | Clean | Almost | Mistake | Unclear |
|---|---|--:|--:|--:|--:|
| THINK | think (right) | 72 → **84** | 12 → **12** | 4 → **0** | 12 → **4** |
| THINK | sink | 0 → **0** | 4 → **16** | 96 → **84** | 0 → **0** |
| WEST | west (right) | 100 → **100** | 0 → **0** | 0 → **0** | 0 → **0** |
| WEST | vest | 0 → **0** | 0 → **4** | 100 → **96** | 0 → **0** |
| VET | vet (right) | 92 → **88** | 4 → **12** | 4 → **0** | 0 → **0** |
| VET | wet | 0 → **0** | 0 → **0** | 100 → **100** | 0 → **0** |
| THICK | thick (right) | 64 → **72** | 8 → **4** | 8 → **8** | 20 → **16** |
| THICK | sick | 0 → **0** | 0 → **0** | 100 → **100** | 0 → **0** |
| WHEEL | wheel (right) | 100 → **100** | 0 → **0** | 0 → **0** | 0 → **0** |
| WHEEL | veal | 4 → **0** | 4 → **0** | 92 → **100** | 0 → **0** |
| VEST | vest (right) | 96 → **96** | 0 → **0** | 4 → **4** | 0 → **0** |
| VEST | west | 0 → **0** | 0 → **4** | 100 → **96** | 0 → **0** |
| THIN | thin (right) | 68 → **84** | 0 → **4** | 12 → **8** | 20 → **4** |
| THIN | tin | 0 → **0** | 0 → **0** | 100 → **100** | 0 → **0** |
| WINE | wine (right) | 100 → **100** | 0 → **0** | 0 → **0** | 0 → **0** |
| WINE | vine | 16 → **28** | 8 → **4** | 76 → **68** | 0 → **0** |
| VEIL | veil (right) | 88 → **100** | 0 → **0** | 12 → **0** | 0 → **0** |
| VEIL | whale | 0 → **0** | 0 → **0** | 100 → **100** | 0 → **0** |

## 5. Ear and lips together (GRID)

**These numbers belong to the model before.** Its recordings are not on this computer any more, so the exam was not
repeated. Four people filmed and recorded at once, words cut out of fluent sentences. "Opposite" means a mistake called
clean or a clean word called a mistake.

| Drill and what was said | n | Ear only: right | opposite | Ear and lips: right | opposite |
|---|---|---|---|---|---|
| en-think ok | 30 | 57 % | 30 % | 57 % | 30 % |
| en-think thAsF | 29 | 41 % | 28 % | 41 % | 28 % |
| en-think thAsS | 100 | 92 % | 1 % | 92 % | 1 % |
| en-very ok | 25 | 72 % | 4 % | 76 % | 4 % |
| en-very vAsW | 216 | 43 % | 34 % | 42 % | 29 % |
| en-well ok | 216 | 50 % | 27 % | 54 % | 25 % |
| en-well wAsV | 25 | 80 % | 4 % | 80 % | 4 % |

Words cut from fluent speech are harder than the single words the app asks for, and four people are few.

## What this means

- A Russian accent is heard much better, but not always. A Russian *в* at the W sign is called a mistake in 72 % (37 %
  before), and where V is asked for it passes in 69 % (31 %). *С* for TH is caught in 90 %, *з* in 77 %, *ф* in 76 %, *т* only
  in 58 %.
- People who say the sound right did not pay for it: in all three exams of native speech right words pass about as often
  as before and are blamed less often. One exception: on new words a right W is blamed in 14 % (9 % before), while a right V
  is blamed in 19 % (31 %).
- The price is mistakes in native voices: in the first exam 79 % of them are caught instead of 81 %, for TH 71 % instead of
  76 %, for V 71 % instead of 76 %.
- *Sink* at the THINK sign, the first word of the game: none of the 25 macOS voices passes (21 are called a mistake, 4 get
  "almost"), but 4 of the 13 test people who said it do, as before.
- Still weak: *три* and *tree*, a hard *т* (*та, то, ту*), *berry* for *very*. On new words V and B are the weakest sounds.
- The macOS voices got worse in places. F for TH is caught in 38 % instead of 52 %: *free* passes as *three* in 13 of 25
  voices (6 before), *fink* as *think* in 8 (5). *Vine* passes as *wine* in 7 (4), *bail* as *veil* in 16 (7), and *vine* said
  right passes in 17 instead of 21, the rest mostly "almost". With people *free* passes as often as before, 21 % against 20 %.
- These are Russian words, not English words with an accent. No learner has been recorded yet. This matters most, and no
  exam here replaces it.
- The app checks one sound, not the whole word. In the H and Spanish V drills almost half of unrelated words pass as clean.
- 90 % balanced accuracy is not reached on any exam. When the app does give a definite verdict on drill words, it is right in
  94 % of cases.

## How it was trained

- 50,450 Russian recordings of 878 people were added, 80 % of the people for training. Russian has no W and no TH, so these
  words are never a right W or TH, only what is said instead. Soft consonants count as their hard twins, and *з* counts
  as S because there is no Z class.
- 12,970 English recordings had been missed by accident: the list of archives to download was one off, so *tree*, *van*,
  *vase* and *valley* had been picked and never fetched.
- A third of the words stop after 200 to 490 ms. After that there is nothing, or only the noise of the room.
- Two rounds of `train.py --start`. The first went on from the model before for 9,000 steps. The second went on from 0.7 of
  the result and 0.3 of the model before, with *tree*, *sink*, *tin* and other rare look-alikes drawn more often, and was
  stopped after 6,000 of 9,000 steps.
- The weights in the app are the plain average of the second round and the model before. On the people used for choosing,
  the second round alone was 2 points worse on the first exam and passed 3 of 25 *sink* by the macOS voices.
- The calibration was fitted again, with a Russian share and a heavier S, see [calibration.md](calibration.md#what-counts-how-much).
- Nobody has checked yet that a single round gives the same result.

## Size and speed

The model file is 0.74 MB compressed. One opinion takes about 5 ms on a laptop (Apple M4), in Chrome's engine and in
Safari's. It was 9 ms until `src/voice/network.ts` took eight inputs at a time; the verdicts stayed the same, the table of
section 4 was run again to make sure.

The game asks two or three times per word, next to face tracking. In Chrome with the processor slowed down four times and
a slower graphics card imitated (35 ms per face) the verdict comes 0.39 s after the voice, slowed down six times (56 ms per
face) 0.45 s, against 0.36 s on the laptop itself. It was not timed on a phone.

## A model trained on everybody

An earlier network was also trained on all the volunteers. It passed *sink* for *think* far more often on the macOS
voices, and there were no unheard volunteers left to check it on, so it was rejected. The app keeps the model trained on 80 %.
