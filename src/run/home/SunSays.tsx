import type { SunTone } from '../sun/Sun';
import { useBefore } from '../useBefore';

interface SunSaysProps {
  /** Null while it is silent. */
  readonly says: string | null;
  readonly tone: SunTone;
}

/** As long as says-gone in home.css. */
const LEAVE_MS = 160;

/** The word that the sun on the home screen says. */
export function SunSays({ says, tone }: SunSaysProps) {
  const last = useBefore(says ?? '', { says, tone }, LEAVE_MS)?.value;
  return (
    <>
      {last?.says ? (
        <p className="home__says home__says--last" data-tone={last.tone}>
          {last.says}
        </p>
      ) : null}
      {says ? (
        <p key={says} className="home__says" data-tone={tone}>
          {says}
        </p>
      ) : null}
    </>
  );
}
