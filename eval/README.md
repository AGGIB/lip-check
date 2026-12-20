# Lip Check evaluation

How the lip-shape classifier in `src/lips/model.json` is trained and measured. The results are in
[`report.md`](report.md); this page explains how to reproduce them and how to read them.

## Data

[GRID audio-visual sentence corpus](https://zenodo.org/records/3625687) (Cooke, Barker, Cunningham, Shao, 2006),
CC BY 4.0. Speakers s1–s16, 50 clips each, frontal studio video at 360 × 288, 25 fps, with word-level alignments.
GRID sentences are fixed ("set white with v three now"), so the words that carry the watched sounds occur often:
*white, with, one* (W), *five, v* (F/V), *three* (TH), *set, six, seven* (S). The /f/ of *four* is left out: the
lips already round for its vowel.

Only the clips that are needed are downloaded (HTTP range requests into the Zenodo zips), and each video is deleted
once its features are extracted. Nothing derived from GRID is committed: `eval/data/` is gitignored.

## Pipeline

| Step | Code | Output |
|---|---|---|
| Fetch clips + alignments, transcode MPEG-1 to all-intra H.264 | `grid/fetch_grid.py` | temporary mp4 |
| Run the app's own tracking on every frame in headless Chrome | `extract.ts`, `../eval.html`, `../src/eval/evalMain.ts` | `data/grid/<speaker>.json` |
| Label frames from the word alignments | `grid/align.ts`, `grid/labels.ts` | in memory |
| Train, choose settings and verdict thresholds, test on held-out speakers | `train.ts`, `train/*` | `src/lips/model.json`, `report.md` |

The features come from the same code the app runs on a phone (`extractFeatures`, `mouthColorStats`, `toVector`), so
the numbers describe the shipped pipeline, not a re-implementation of it.

## Reproduce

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

## How the model is chosen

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

## Reading the report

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

## What the numbers support

Read the current `report.md` for the figures. In short:

- **W rounding is the most reliable.** In cross-validation about half of the W words get a verdict and most
  verdicts are right, but it varies a lot by speaker: from near-perfect to "always try again".
- **V is weaker.** Lip-to-teeth contact is harder to see than rounding, so about half of the V attempts end in
  "try again", and the held-out V cases (n = 14) show more wrong verdicts than cross-validation.
- **TH is not judged.** On GRID the model cannot tell TH from S or F (native speakers often keep the tongue behind
  the teeth), so no thresholds make TH verdicts right two times out of three and the model abstains on it. The app
  asks learners for the tongue between the teeth, which should be easier to see, but that is untested.
- These figures come from native speakers on 360 × 288 studio video, with mistakes simulated by other words. They
  do not predict learners' phones in either direction: a closer, sharper face and deliberate learner sounds should
  help; room light and camera angle may hurt.
- **Next step**: collect consented selfie takes from Oki learners, label the W/V/TH words, and re-run this pipeline
  on them. The app already computes the exact per-frame features on-device, so an opt-in could send those numbers
  instead of video.
