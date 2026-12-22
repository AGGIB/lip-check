import { reportError } from '../app/reportError';
import { validateSoundModel, type SoundModel } from './soundModel';

let loading: Promise<SoundModel | null> | null = null;

async function load(): Promise<SoundModel | null> {
  try {
    const { default: raw } = await import('./voiceModel.json');
    return validateSoundModel(raw);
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
