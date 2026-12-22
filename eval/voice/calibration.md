# Calibrating feedback for a target sound

The exercise tests one initial consonant or one final vowel. Native words with a different sound stand in for
learner substitutions. For example, a recording that starts with V can test whether the W drill catches V.
The benchmark cannot establish whole-word accuracy or accuracy on accented learners. The camera is off.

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

## Reading the numbers

- **balanced** gives equal weight to the six sounds. Each sound gives half the weight to accepting correct
  speech and half to detecting substitutions, averaged equally over the substitutions, including TH → F.
  "Almost" and retries receive zero credit. The first report includes missed speech as failures.
- **exact** also requires naming the right substitution. **withoutF** is a diagnostic only.
- **coverage** is the fraction receiving "clean" or a specific mistake with the same weights. Dividing
  balanced by coverage describes the reliability of those decisions. This can increase just by abstaining more.
- **falseAlarm** counts correct speech called a specific mistake. **misses** counts substitutions called clean.
  **otherClean** and **otherRejected** report unrelated examples separately. A retry includes undetected speech.
  Synthetic data have no unrelated examples.
- The score displayed after an attempt is mapped to a range for that verdict. It is not an accuracy measurement.

## The current model on the development speakers

Fitted on the first exam's words and the drill words of the `choose` speakers. Words nobody said in training are judged
with the same folds and never fitted. Missed speech counts as a failure. The held-out results are in [report.md](report.md).

| Words | Pairs | Balanced | Exact | Coverage | Correct among definite | False alarm |
|---|---:|---:|---:|---:|---:|---:|
| First exam | 9,044 | 85.68% | 84.34% | 91.33% | 93.82% | 4.69% |
| Drill words | 2,717 | 86.15% | 85.65% | 92.59% | 93.04% | 4.05% |
| Nobody said in training | 6,310 | 79.15% | 78.21% | 89.97% | 87.97% | 10.42% |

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
