# Listening model: what is measured so far

The model in `src/voice/voiceModel.json` is an earlier, smaller network than the one `train.py` describes now (channels
16/32/48 instead of 24/48/72, and no separate class for the soft Spanish b/v). It was trained on every volunteer, so it
has no unheard volunteer left to be measured on.

## Single words by macOS voices

Every practice word and every mistake it can turn into, said by voices that are not in the training data
(`isolated.ts`, sound only, no lips). Synthetic voices are cleaner than a phone recording, so these figures are
probably optimistic.

```
sound  said      n   clean almost mistake (right kind) another-word
W      right   125    96%     3%     1%     0%           0%
W      wAsV    125     0%     4%    90%    90%           6%
V      right   125    92%     8%     0%     0%           0%
V      vAsW    100     0%     3%    97%    97%           0%
V      vAsB    125    70%    30%     0%     0%           0%
TH     right   125   100%     0%     0%     0%           0%
TH     thAsS   100     9%    35%    56%    56%           0%
TH     thAsT   125    26%    21%    51%    46%           2%
TH     thAsF   125    83%     5%     1%     0%          11%
B      right    90    54%    46%     0%     0%           0%
B      bAsV    125     1%    28%    71%    71%           0%
H      right    90    99%     1%     0%     0%           0%
H      hAsX     90     1%    12%    87%    87%           0%
O      right    90   100%     0%     0%     0%           0%
O      oAsA     90     4%     4%    91%    91%           0%
```

"clean", "almost", "mistake" and "another-word" are what the learner would be told; "right kind" is the share where the
named mistake is the one that was made.

Weak spots: *berry* for *very* and *fink* for *think* are never called a mistake by ear, *tink* and *sink* only about
half of the time, and a correct Spanish V comes out as "almost" in 46 % of cases.

## Not measured yet

- The larger network, and the first exam (volunteers the model has not heard).
- Learners with a real accent on their own phones. This matters most, and no exam here replaces it.
