# Lip Check by Oki — design

Test assignment for **Oki: Language Learning** (formerly *Aleem — English with AI*, Aleem Labs, KZ).
Ask: "build a demo/MVP of a growth feature + a launch video for it" (refs: Higgsfield launches, launch videos on X).

## Why this feature

- **Trend to ride.** Dec 2026: GPT-6.3 Astra "reads lips" — a Dylan Page TikTok on creepy uses of it has 10.7M views
  (passcodes from finger movement, lie detection, lip reading). Flip the narrative: *AI that reads lips, finally used for good.*
- **Fits Oki's core market.** Oki is #1 in education in KZ/KG/UZ/TJ/TM; most learners are Russian/Kazakh speakers.
  Their most stereotypical English mistakes are *visible on the lips*: **W→V** ("vell"), **TH→S/F** ("sink", "fink"),
  and the reverse **V→W** overcorrection. Oki's existing speaking practice *hears* you; Lip Check *shows* you why.
- **Growth mechanics.** Zero-install web flow (camera in the browser) → 3 words → Accent Score → a 9:16 clip of *your own lips*
  with the verdict, ready for TikTok/Reels → challenge link ("Aidos scored 64. Can you beat it?") → friend plays → CTA to Oki.
  The artifact people share *is* the product demo.

## Goals

1. Working mobile-first web MVP: live lip tracking, 3-word accent test, per-word verdict with evidence (your mouth at the
   moment of the mistake vs the target shape) and a fix tip, Accent Score, share clip, challenge link, CTA to Oki.
2. Honest tech: on-device MediaPipe Face Landmarker (478 landmarks + 52 blendshapes) + a small classifier
   **trained and evaluated on real speakers** (GRID audio-visual corpus, CC BY 4.0), accuracy reported in the README.
3. A ~45 s 16:9 launch video for X in the Higgsfield / X-launch register: hook-first, bold type, beat-synced cuts, real product
   footage, clear CTA.

## Non-goals / anti-goals

- No accounts/backend; challenge state lives in the URL. No sending video anywhere (privacy is a selling point).
- No paid AI APIs or corporate subscriptions (explicit user constraint). Everything is made locally: code, motion design,
  synthesized music/SFX, open-licensed footage.
- Not claiming to detect what lips can't show: tongue-only contrasts (r/l, t/d, ship/sheep length) are out of scope.
- Failure even if it "works": confident wrong verdicts. When unsure, say "couldn't see clearly — try again", never guess.

## Decisions (made by me, user said "continue")

- **Platform:** Vite + React + TypeScript web app, mobile-first (phone-width column on desktop). UI copy **ru** (default for
  Oki's market) + **en** (video / X audience), switchable.
- **Visible articulation classes:** `round` (w), `lipTeeth` (f/v), `dental` (th, tongue between teeth), `spread` (s/z),
  `closed` (p/b/m), `other`. A take is judged at the target sound's onset window, found from the mic level.
- **Classifier:** standardized feature vector → softmax regression (`model.json`). Features: normalized lip geometry
  (relative to a 1-second neutral baseline), mouth blendshapes, inner-mouth colour stats (teeth / tongue / dark fractions —
  tongue visibility is what separates TH from S/F). Weights trained in a Node script on GRID onset/offset frames, evaluated
  on held-out speakers.
- **Test words:** `well` (W, error → V), `think` (TH, errors → S, F), `very` (V, error → W). Practice lists per sound.
- **Brand:** Oki orange `#FF6A13`, cream `#FFF6EC`, warm ink `#1A1410`; mint `#19C37D` = correct, magenta `#E8336D` = mistake.
  Fonts: **Unbounded** (display, Cyrillic) + **Onest** (UI, Cyrillic). Motif: Oki's detective cat with a magnifier → "case file /
  evidence" framing, HUD labels.
- **Video:** Remotion in the same package (reuses app components + real analysis data), 1920×1080@30, 120 BPM so every cut
  lands on a beat; music and SFX synthesized by a local script; footage = GRID speakers with real tracking overlays,
  dramatized prompts disclosed in credits/README.

## Changed during the build

- **Video renderer:** Remotion (~300 MB) did not fit on the disk. The video is a page with a deterministic `seek(t)`,
  stepped frame by frame by headless Chrome and piped into ffmpeg (`video/render.ts`). Same idea, no extra package.
- **Verdict thresholds:** tuned per sound by speaker-grouped cross-validation on right minus 2 × wrong verdicts
  and shipped in `model.json`. On GRID no thresholds judge TH well enough, so the model abstains on it and the app
  shows "no score for TH yet" with the lips and a tip, instead of asking for take after take (see `eval/README.md`).

## Approaches considered

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| A | Send the clip to a multimodal LLM (e.g. Astra `video_read`) and ask for feedback | Magic demo, but latency/cost, unverifiable accuracy, needs paid API (forbidden) | ✗ |
| B | **On-device landmarks + trained tiny classifier** | Real-time, private, free, measurable on real data; limited to visible sounds | ✓ chosen |
| C | Hand-tuned thresholds only | Fast to write, but no evidence it works on real faces | used only as bootstrap weights |

## Left to the builder

Exact copy wording, animation timings, practice-list words, visual details within the tokens above.
