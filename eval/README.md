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
| Second exam | Every practice word and every mistake it can turn into ("vell", "sink", "jola"), said by the voices built into macOS |
| Third exam, ear and lips together | [GRID](https://zenodo.org/records/3625687) (CC BY 4.0), where the same person is heard and seen |

Speakers are split by a hash of their id: 80 % train, 10 % choose the settings, 10 % are heard once for the report. The
shipped model is then trained on everybody, so it has no unheard speaker left to measure it on.

### Pipeline

Sound is never written to disk: the clips are streamed and only spectrograms are kept, made by the app's own code.

| Step | Code |
|---|---|
| Choose words and people | `voice/words.json`, `voice/pick_words.py` |
| Stream the clips, keep spectrograms | `voice/fetchWords.ts` (`src/voice/logMel.ts`) |
| Find the word in each clip | `voice/spans.ts` (`src/voice/speechSpan.ts`) |
| Train the two networks (first sound, last vowel) | `voice/train.py` |
| Pack the weights for the app (int8) | `voice/export.py` |
| First exam: unheard volunteers | `voice/evaluate.ts` |
| Second exam: single words with real mistakes | `voice/isolated.ts` |
| Third exam: ear and lips on the same people | `grid/fetch_grid_audio.py`, `voice/together.ts` |

All three exams run the app's own `hear` and `decide`, not a copy of them.

### Reproduce

Needs Node 22+, ffmpeg and python3. Training needs `pip install mlx numpy` and an Apple Silicon Mac; it is free and
local. The download streams about 9 GB of archives and keeps about 200 MB.

```sh
D=eval/data/voice
mkdir -p $D/mel; python3 eval/voice/pick_words.py $D
for s in dev/{0..11} test/{0..11}; do node scripts/run-ts.mjs eval/voice/fetchWords.ts $D/en_pick.json en $D/mel $s; done
for s in dev/{0..2} test/{0..2}; do node scripts/run-ts.mjs eval/voice/fetchWords.ts $D/es_pick.json es $D/mel $s; done
node scripts/run-ts.mjs eval/voice/spans.ts $D/mel

# a model that has not heard the exam speakers, and its exams
python eval/voice/train.py $D onset $D/out && python eval/voice/train.py $D ending $D/out
(cd eval/voice && python export.py ../data/voice/out ../data/voice/exam.json)
node scripts/run-ts.mjs eval/voice/evaluate.ts $D $D/exam.json test
node scripts/run-ts.mjs eval/voice/isolated.ts $D/say $D/exam.json      # macOS only
python3 -I eval/grid/fetch_grid_audio.py eval/data/grid $D/grid s1 s2 s9 s10
node scripts/run-ts.mjs eval/voice/together.ts $D/grid $D/exam.json

# the shipped model
python eval/voice/train.py $D onset $D/out --final && python eval/voice/train.py $D ending $D/out --final
(cd eval/voice && python export.py ../data/voice/out ../../src/voice/voiceModel.json --final)
```

### How the verdict is chosen

- The network answers with a class for the first sound (W, V, TH, S, F, T, B, Spanish soft B, H/J, vowel, other) or the
  last vowel (O, A, E, other). `SOUND_RULES` in `src/judge/decide.ts` says how much each answer speaks for the right
  sound or for a mistake, in the light of the word on the screen: an F heard in "very" is mostly a V said without voice.
- For W, V and the Spanish V the lips are added as odds. For H and the final O they are not: both ways of saying them
  look too much alike.
- *Think* said as *fink* sounds almost like the right word even to people. The ear does not name this mistake; it is
  named only when the camera sees the lip on the teeth.
- Between "clean" and "mistake" there is "almost", so a doubtful sound never becomes a confident accusation.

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
