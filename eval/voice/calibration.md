# Calibrating feedback for a target sound

The exercise tests one initial consonant or one final vowel. Native words with a different sound stand in for
learner substitutions. For example, a recording that starts with V can test whether the W drill catches V. Russian words
(*вест*, *три*, *синк*) do the same for the sounds a Russian speaker brings along.
The benchmark cannot establish whole-word accuracy or accuracy on English words said with an accent. The camera is off.

## Reproduce

After preparing the [voice data](../README.md#reproduce), run the following from the project root.

```sh
D=eval/data/voice
M=src/voice/voiceModel.json
node scripts/run-ts.mjs eval/voice/calibrate.ts "$D" "$M" src/judge/calibration.json
node scripts/run-ts.mjs eval/voice/isolated.ts "$D/say" "$M"  # macOS
```

Recalibrate after changing the acoustic model. Omit the output argument to inspect the five-fold estimates
without replacing the weights. A new process picks up the new JSON. Once the network, calibration and thresholds
are fixed, run `node scripts/run-ts.mjs eval/voice/evaluate.ts "$D" "$M" test` on held-out speakers.

The speaker split uses CRC32 of the speaker ID modulo 10. Buckets 0–7 train the acoustic model, bucket 8
(`choose`) fits the calibrations, and bucket 9 (`test`) measures the final result. For each fold within
`choose`, all uses of a speaker's clips are withheld together. Only detected speech is used for fitting.
The final weights use all five folds. These development estimates reflect model and threshold selection.

## What counts how much

Right words weigh as much as all mistakes together, unrelated words 0.4 of that. Two numbers were chosen by hand on the
`choose` speakers and the macOS voices:

- **Russian words are a quarter of every label they belong to** (`ACCENT_SHARE`), however many recordings there are. At a
  half, mistakes were caught hardly more often and the exams of native speech lost 1 to 2 points.
- **In TH the mistake S weighs three times as much as T or F** (`MISTAKE_SHARES`). With equal weights 3 of 25 *sink* by the
  macOS voices passed as a clean *think* after 300 ms. With these none do, and *think*, *thick* and *thin* pass as often.
  The price: Russian *т* for TH is caught in 45 % instead of 55 %, *ф* in 55 % instead of 65 %.

## The current model on the development speakers

Fitted on the first exam's words, the drill words and the Russian words of the `choose` speakers. Words nobody said in
training are judged with the same folds and never fitted. Missed speech counts as a failure. The held-out results are in
[report.md](report.md). "Before" is the model of commit 32c2092.

| Words | Pairs | Balanced | Before | Exact | Coverage | Correct among definite | False alarm | Before |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| First exam | 9,044 | 84.65% | 85.68% | 83.38% | 90.78% | 93.24% | 4.81% | 4.69% |
| Drill words | 2,717 | 85.60% | 86.15% | 85.08% | 91.86% | 93.19% | 3.81% | 4.05% |
| Nobody said in training | 6,310 | 78.60% | 79.15% | 77.67% | 89.21% | 88.10% | 8.59% | 10.42% |

Russian words, whole word, the same folds. "Mistake" is any mistake, "named" is the one that was made.

| Exercise | They said | Pairs | Clean | Almost | Mistake | Named | Unclear |
|---|---|---:|---:|---:|---:|---:|---:|
| W | в | 714 | 13% | 5% | 68% | 68% | 13% |
| V | в (right) | 714 | 65% | 12% | 14% | – | 9% |
| TH | с, з | 1,447 | 4% | 4% | 82% | 76% | 9% |
| TH | т | 673 | 14% | 12% | 46% | 33% | 28% |
| TH | ф | 349 | 5% | 16% | 61% | 50% | 17% |

## Development comparison with the acoustic model from 793eac2

The same 9,044 exercise/clip pairs from 1,936 development speakers were scored both ways. In 142 pairs speech
was not detected. Unrelated cases are included in the counts and assessed separately from balanced accuracy.

| Feedback | Balanced | Exact | Coverage | Correct among definite | False alarm | Unrelated accepted |
|---|---:|---:|---:|---:|---:|---:|
| Original | 75.48% | 74.49% | 84.86% | 88.94% | 4.15% | 36.43% |
| Calibrated, five folds | 80.58% | 79.36% | 88.61% | 90.93% | 5.29% | 29.55% |

On detected speech only, balanced accuracy rose from 76.43% to 81.59%. The increase in false alarms matters
for learner feedback. On 1,650 synthetic examples, the calibrated version scored 84.41% balanced. Synthetic
speech helped tune the TH/F rule, so this is a regression check.
