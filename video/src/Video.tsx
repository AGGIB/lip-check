import { sceneAt } from '../timeline';
import { COPY, ui, type Lang } from './copy';
import { Demo } from './scenes/Demo';
import { End, Privacy } from './scenes/closing';
import { Loop } from './scenes/Loop';
import { Hook, Lips, Reveal } from './scenes/opening';
import { Words } from './scenes/Words';
import type { Session } from './session';

interface VideoProps {
  /** Seconds since the start of the video. */
  readonly t: number;
  readonly lang: Lang;
  readonly session: Session;
}

/** One frame of the launch video: the scene on screen at `t`, at its scene-local time. */
export function Video({ t, lang, session }: VideoProps) {
  const { scene, local } = sceneAt(t);
  const copy = COPY[lang];
  const by = ui(lang, 'brand.by');
  const first = session.words[0];
  if (!first) throw new Error('the session has no words');
  return (
    <main className="video" data-scene={scene.id}>
      {scene.id === 'hook' ? <Hook t={local} copy={copy} /> : null}
      {scene.id === 'lips' ? <Lips t={local} copy={copy} footage={first.footage} /> : null}
      {scene.id === 'reveal' ? <Reveal t={local} copy={copy} by={by} /> : null}
      {scene.id === 'demo' ? <Demo t={local} copy={copy} word={first} /> : null}
      {scene.id === 'words' ? <Words t={local} copy={copy} lang={lang} session={session} /> : null}
      {scene.id === 'loop' ? <Loop t={local} copy={copy} lang={lang} session={session} /> : null}
      {scene.id === 'privacy' ? <Privacy t={local} copy={copy} /> : null}
      {scene.id === 'end' ? <End t={local} copy={copy} by={by} /> : null}
    </main>
  );
}
