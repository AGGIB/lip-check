# The voice off screen

Six short lines, 24 kHz mono, 16 bit. They are read by `../voice.ts`; `../lines.ts` says when each one is heard.

## Where it comes from

Made on this computer with Kokoro-82M, an open speech model. No service was called and nobody's voice was copied.

- Weights: `onnx-community/Kokoro-82M-v1.0-ONNX-timestamped`, revision `dd4401a9`, file `onnx/model_fp16.onnx` (sha256 `220724d5c5e0cc01be30f38faa6cf0c895a7cde6e7773e91db2973c8c7e5123c`), made from `hexgrad/Kokoro-82M`.
- Licence of the weights and of the voices: Apache-2.0, as stated on the model cards. They name their training data: permissive and synthetic speech, and two CC BY sets, Koniwa (CC BY 3.0) and SIWIS (CC BY 4.0).
- Speaker: a blend of three of the model's own voices, 0.4 `am_michael` + 0.35 `am_fenrir` + 0.25 `em_alex`, then played 5 % faster, so 5 % higher.

## What it says

The phonemes went into the model directly. The Russian accent is in them, not in the spelling.

| File | Heard | Phonemes | Speed | Afterwards |
| --- | --- | --- | --- | --- |
| `sink.wav` | I sink! | `ˈaj sˈiŋk!` | 0.88 | "s" 0.25 s after "I", 10 % longer, +8 dB above 4.2 kHz; breath of the "k" 1.8 times longer, +12 dB |
| `perfect.wav` | my English is perfect! | `mˌaj ˈinɡliʃ iz pˈɛrfˌɛkt!` | 1.35 | 1.2 times quicker at the same pitch, last "t" +8 dB |
| `vet.wav` | It is so vet! | `ˌit iz sˌo vˈɛt!` up to "so", then `vˈet!` | 0.95, 1 | "v" 0.55 s after "It", +5 dB; the "e" 14 % shorter |
| `vhat.wav` | Vhat? | `vˈɔt?` | 1.05 | |
| `whale.wav` | A white whale! | `ə wˈajt wˈejl!` | 0.9 | "w" 0.45 s after "A" |
| `think.wav` | Think! | `θˈɪŋk!` | 0.75 | "th" 0.15 s long, +7 dB; "k" +4 dB |

## Your own voice instead

1. Record the line and save it under the same name: wav, 16 bit, any sample rate, mono or stereo. Cut it close, about 0.02 s before the first sound.
2. In `../lines.ts` set `mark` to the second of your file where the telling sound starts (the "s" of "sink", the "v" of "vet", the "w" of "whale"; in the other lines the first sound), and `words` and `end` to match.
3. `node scripts/run-ts.mjs video/reel/sound/render.ts`

Loudness, tone and the place in the mix are set by the script. The times to hit: "s" 0.25 s after "I", "v" 0.55 s after "It", "w" 0.45 s after "A", and "my English is perfect" in one second.
