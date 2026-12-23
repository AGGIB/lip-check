import { reportError } from '../app/reportError';
import { validateSoundModel, type SoundModel } from './soundModel';
import modelUrl from './voiceModel.json?url';

let loading: Promise<SoundModel | null> | null = null;

async function load(): Promise<SoundModel | null> {
  try {
    // Not `import()`: browsers may remember that a module did not arrive, and a second try would then fail without asking.
    const response = await fetch(modelUrl);
    if (!response.ok) throw new Error(`the server answered ${response.status}`);
    return validateSoundModel(await response.json());
  } catch (error: unknown) {
    reportError('loading the sound model', error);
    loading = null; // a dropped connection must not cost the whole visit its ears
    return null;
  }
}

/** The listening model, fetched once and only when the camera test opens. Null when it could not be loaded. */
export function loadVoiceModel(): Promise<SoundModel | null> {
  loading ??= load();
  return loading;
}
