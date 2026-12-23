# Lip Check evaluation

The app judges a word with two small models. The **listening** model (`src/voice/voiceModel.json`) leads and the
**lip** model (`src/lips/model.json`) adds to it; `src/judge/decide.ts` turns both into a verdict. Without a microphone
the lips decide alone.

- Listening, and both together: results in [`voice/report.md`](voice/report.md), how to reproduce them [below](#listening).
- Lips alone: results in [`report.md`](report.md), how to reproduce and read them [further down](#lips).

## Listening

### Data

| Used for | Source |
|---|---|
| Training, choosing settings, first exam | [Multilingual Spoken Words Corpus](https://mlcommons.org/datasets/multilingual-spoken-words/) (MLCommons, CC BY 4.0, cut from Common Voice): one-second clips of single words by volunteers with their own microphones. About 700 frequent English and Spanish words, up to 110 people per word |
| Training, and two more parts of the first exam | 370,000 more clips of the same corpus: 17,700 words by 41,900 people, labelled by spelling rules (`voice/sounds.py`). Includes the drill words and the real words they turn into. Another 13,000 clips come from two archives that were missed at first: *tree*, *van*, *vase* |
| Training, and the accent exam | 50,000 Russian clips of the same corpus: 6,300 words by 880 people that start with the sounds a Russian speaker puts in place of TH and W (*три*, *зри*, *вест*), and some others. Russian has no W and no TH, so these words only show what is said instead |
| Second exam | Every practice word and every mistake it can turn into ("vell", "sink", "jola"), said by the voices built into macOS |
| Third exam, ear and lips together, not repeated for the present model | [GRID](https://zenodo.org/records/3625687) (CC BY 4.0), where the same person is heard and seen |

Speakers are split by a hash of their id: 80 % train, 10 % choose the settings, 10 % are heard once for the report.

The words of the first exam are also trained on, said by other people, so a network can pass by recognising the word
instead of the sound. A learner says things that are not words ("vell", "tink"). That is why a fifth of the other word
families (words with the same first four letters) is never trained on: half of them to choose with, half for the last
exam. The first exam therefore has three parts: its own words, the drill words, and words nobody said in training.

The accent exam asks the same with Russian words: is *вест* at the W sign heard as V, and *синк* at the TH sign as S? It
also gives every answer three times, 300 and 400 ms after the start of the word and after all of it, because the game
answers while the word is still being said.

The app uses the model trained on the 80 %, the same one the exams describe. A model trained on everybody was tried and
rejected, see [`voice/report.md`](voice/report.md).

### Pipeline

Sound is never written to disk: the clips are streamed and only spectrograms are kept, made by the app's own code.

| Step | Code |
|---|---|
| Choose words and people | `voice/words.json`, `voice/pick_words.py`; for the larger part `voice/pick_more.py`; Russian words `voice/pick_accent.py` |
| Stream the clips, keep spectrograms | `voice/fetchWords.ts` (`src/voice/logMel.ts`) |
| Find the word in each clip | `voice/spans.ts` (`src/voice/speechSpan.ts`) |
| Set aside the words of the exams | `voice/clips.py` |
| Train the two networks (first sound, last vowel) | `voice/train.py`, damaged on purpose by `voice/augment.py` |
| Pack the weights for the app (int8) | `voice/export.py`, run by `src/voice/network.ts` |
| Turn the network's answers into verdicts | `voice/calibrate.ts` |
| First exam: unheard volunteers | `voice/evaluate.ts` |
| Accent exam: Russian sounds, and answers before the word is over | `voice/accent.ts` |
| Second exam: single words with real mistakes | `voice/isolated.ts` |
| Third exam: ear and lips on the same people | `grid/fetch_grid_audio.py`, `voice/together.ts` |

All exams run the app's own `hear` and `decide`, not a copy of them.

### Reproduce

Needs Node 22+, ffmpeg and python3. Training needs `pip install mlx numpy` and an Apple Silicon Mac; it is free and
local. The download streams about 21 GB of archives and keeps about 1.5 GB.

```sh
D=eval/data/voice
mkdir -p $D/mel; python3 eval/voice/pick_words.py $D
for s in dev/{0..11} test/{0..11}; do node scripts/run-ts.mjs eval/voice/fetchWords.ts $D/en_pick.json en $D/mel $s; done
for s in dev/{0..2} test/{0..2}; do node scripts/run-ts.mjs eval/voice/fetchWords.ts $D/es_pick.json es $D/mel $s; done
node scripts/run-ts.mjs eval/voice/spans.ts $D/mel

# the larger part: 29 of the corpus's 104 training archives
mkdir -p $D/mel-train; python3 eval/voice/pick_more.py $D
for s in 9 11 17 25 27 45 57 60 62 63 68 69 71 72 73 74 76 78 81 83 84 85; do node scripts/run-ts.mjs eval/voice/fetchWords.ts $D/en_more.json en $D/mel-train train/$s; done
for s in 0 1 6 7 8 10 15; do node scripts/run-ts.mjs eval/voice/fetchWords.ts $D/es_more.json es $D/mel-train train/$s; done
node scripts/run-ts.mjs eval/voice/spans.ts $D/mel-train

# Russian words, and the two English archives with "tree", "van" and "vase": 2.8 GB streamed, 200 MB kept
mkdir -p $D/mel-accent; python3 eval/voice/pick_accent.py $D
node scripts/run-ts.mjs eval/voice/fetchWords.ts $D/en_more.json en $D/mel-accent train/75 train/77
node scripts/run-ts.mjs eval/voice/fetchWords.ts $D/ru_accent.json ru $D/mel-accent dev/0 test/0 train/0 train/1 train/4 train/5
node scripts/run-ts.mjs eval/voice/spans.ts $D/mel-accent
python eval/voice/clips.py $D

# the model goes on from the one before; its weights are averaged with the new ones, half and half
git show 32c2092:src/voice/voiceModel.json > $D/before.json
python eval/voice/train.py $D onset $D/out --start $D/before.json
(cd eval/voice && python export.py ../data/voice/out ../../src/voice/voiceModel.json ../data/voice/before.json 0.5)
node scripts/run-ts.mjs eval/voice/calibrate.ts $D src/voice/voiceModel.json src/judge/calibration.json

# its exams
node scripts/run-ts.mjs eval/voice/evaluate.ts $D src/voice/voiceModel.json test
node scripts/run-ts.mjs eval/voice/accent.ts $D src/voice/voiceModel.json test
node scripts/run-ts.mjs eval/voice/isolated.ts $D/say src/voice/voiceModel.json      # macOS only
python3 -I eval/grid/fetch_grid_audio.py eval/data/grid $D/grid s1 s2 s9 s10
node scripts/run-ts.mjs eval/voice/together.ts $D/grid src/voice/voiceModel.json
```

Keep `$D/out` empty before training: `export.py` takes every head it finds there. The model before came from 20,000 steps
without `--start`, as described in that commit; the ending head is still its own. The present weights were trained in two
rounds while this recipe was being found, see [`voice/report.md`](voice/report.md#how-it-was-trained): expect a similar
model from one round, not the same.

### How the verdict is chosen

- `SOUND_RULES` maps each exercise to its target and the substitutions it can name. A small regression per exercise
  maps the listening model's probabilities to those alternatives and an unrelated class. It learns from the
  `choose` speakers. [Calibration and metrics](voice/calibration.md) explains the measurements.
- A weak match to the whole exercise triggers a retry. An ambiguous choice between plausible sounds gets "almost".
- The lips adjust the odds of individual substitutions for W, V and Spanish V. For TH, clear audio alone can
  identify F. We downweight F because weak TH often sounds like F, and lip contact can strengthen that evidence.
  H and final O use audio alone.

## Lips

### Data

[GRID audio-visual sentence corpus](https://zenodo.org/records/3625687) (Cooke, Barker, Cunningham, Shao, 2006),
CC BY 4.0. Speakers s1–s16, 50 clips each, frontal studio video at 360 × 288, 25 fps, with word-level alignments.
GRID sentences are fixed ("set white with v three now"), so the words that carry the watched sounds occur often:
*white, with, one* (W), *five, v* (F/V), *three* (TH), *set, six, seven* (S). The /f/ of *four* is left out: the
lips already round for its vowel.

Only the clips that are needed are downloaded (HTTP range requests into the Zenodo zips), and each video is deleted
once its features are extracted. Nothing derived from GRID is committed: `eval/data/` is gitignored.

### Pipeline

| Step | Code | Output |
|---|---|---|
| Fetch clips + alignments, transcode MPEG-1 to all-intra H.264 | `grid/fetch_grid.py` | temporary mp4 |
| Run the app's own tracking on every frame in headless Chrome | `extract.ts`, `../eval.html`, `../src/eval/evalMain.ts` | `data/grid/<speaker>.json` |
| Label frames from the word alignments | `grid/align.ts`, `grid/labels.ts` | in memory |
| Train, choose settings and verdict thresholds, test on held-out speakers | `train.ts`, `train/*` | `src/lips/model.json`, `report.md` |

The features come from the same code the app runs on a phone (`extractFeatures`, `mouthColorStats`, `toVector`), so
the numbers describe the shipped pipeline, not a re-implementation of it.

### Reproduce

Needs Node 22+, Google Chrome, ffmpeg and python3 (standard library only).

```sh
npm install
# ~2 minutes per speaker; keeps the three clips the launch video uses in eval/data/keep/
node scripts/run-ts.mjs eval/extract.ts \
  --speakers s1,s2,s3,s4,s5,s6,s7,s8,s9,s10,s11,s12,s13,s14,s15,s16 --count 50 \
  --keep s1/srwv3a,s1/pwwy3s,s1/swbv3s
# ~2 minutes; rewrites src/lips/model.json and eval/report.md
node scripts/run-ts.mjs eval/train.ts
```

Training has no randomness, so the same features give the same model. Two GRID quirks are handled in code: on
Zenodo the alignment folders of s5 and s6 are swapped (`fetch_grid.py` matches them by clip id), and a few clips have
fewer than 5 resting-lips frames before the first word, too few to calibrate the way the app does, so they are
skipped and counted in the report.

### How the model is chosen

1. The last two speakers (s15, s16) are set aside. Nothing about them is used until the final test.
2. The other 14 speakers are split into folds of two. For every setting (L2 strength × class balance), one model is
   trained per fold on the remaining speakers and run on that fold's unseen speakers.
3. The same fold models pick the verdict thresholds for that setting, separately for each sound (W, V, TH): each
   model's probabilities sit on their own scale, and W rounding is far easier to see than V or TH.
4. Everything is chosen on **verdicts judged right minus 2 × verdicts that are wrong**. A wrong verdict costs twice
   what a right one earns, and "try again" costs nothing, so a sound is judged only where its verdicts are right more
   than two times out of three; elsewhere it answers "try again" instead of guessing. On a tie the stricter
   thresholds win. This is the spec's anti-goal ("never a confident wrong verdict") made measurable.
5. A sound that no thresholds can judge that well goes in the model's `decision.abstain` list. The app then shows
   the learner's lips next to the target shape and says it does not score that sound yet, instead of asking for take
   after take.
6. The held-out speakers are judged once, by a model trained on all 14 training speakers with the chosen setting
   and thresholds. The shipped `model.json` is retrained on all 16 speakers and carries its thresholds, so it has no
   unseen speaker left to measure it on.

The "lips barely moved" (`notEnough`) verdict is switched off by the tuning: GRID has no partial attempts to reward it.

### Reading the report

- **Cross-validation vs held-out.** The cross-validation table covers 14 speakers, each judged by a fold model that
  never saw them; it is the better guide. The two held-out speakers are a final check, but two speakers is a small
  sample (14 V cases), and the per-speaker table shows how much the result depends on who is speaking.
- **Judged right / wrong** are the headline numbers: the app's real decision code (`judgeAtOnset`) runs on a
  ~0.45 s window around each watched word, and the verdict is compared with what was said. Each word × expectation
  pair (e.g. *well, said correctly*; *well, said as V*) counts equally. What is neither is "unclear", which the app
  shows as "try again".
- Mistakes are **simulated with native words**: "W said as V" is scored on GRID words that start with V/F, and so on.
  A learner's real error can be partial, which is what the app's "not enough" verdict is for.
- **Contaminated** cases are words whose previous word already shows a watched shape (the /ð/ of *with* right before
  *three*). They are reported separately because isolated test words in the app do not have this problem.
- **Late onset** replays the clean cases with the sound onset detected 80 ms late, as the mic-based onset can be for
  quiet sounds.
- **Frames** is single-frame accuracy. It is much lower than the verdict numbers because a verdict pools ~11 frames.

### What the numbers support

Read the current `report.md` for the figures. In short:

- **W rounding is the most reliable.** In cross-validation about half of the W words get a verdict and most
  verdicts are right, but it varies a lot by speaker: from near-perfect to "always try again".
- **V is weaker.** Lip-to-teeth contact is harder to see than rounding, so about half of the V attempts end in
  "try again", and the held-out V cases (n = 14) show more wrong verdicts than cross-validation.
- **TH is not judged by the lips alone.** On GRID the model cannot tell TH from S or F (native speakers often keep the
  tongue behind the teeth), so no thresholds make TH verdicts right two times out of three and the model abstains on
  it. With a microphone the listening model judges TH, see [`voice/report.md`](voice/report.md).
- These figures come from native speakers on 360 × 288 studio video, with mistakes simulated by other words. They
  do not predict learners' phones in either direction: a closer, sharper face and deliberate learner sounds should
  help; room light and camera angle may hurt.
- **Next step**: collect consented selfie takes from Oki learners, label the W/V/TH words, and re-run this pipeline
  on them. The app already computes the exact per-frame features on-device, so an opt-in could send those numbers
  instead of video.
