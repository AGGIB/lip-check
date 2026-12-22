import './correction-word.css';

interface CorrectionWordProps {
  /** Letters before the mistake, e.g. "AMIG" in "AMIGA". */
  readonly before?: string;
  /** Letters that were said wrong, e.g. "V" in "VELL". */
  readonly wrong: string;
  /** What they should have been, e.g. "W". Empty when the letter must not sound at all: only the strike shows. */
  readonly fix?: string;
  /** The rest of the word after the wrong letters, e.g. "ELL". */
  readonly rest: string;
  /** brand: orange marker on paper; inverse: white marker on a loud colour. */
  readonly tone?: 'brand' | 'inverse';
  readonly size?: 'hero' | 'title';
  readonly animate?: boolean;
  readonly label: string;
}

/**
 * A teacher's correction: the wrong letters struck through with a marker, the right ones written above.
 * It is Lip Check's core idea in one glyph, reused on the verdict, the Oki offer and the share clip.
 */
export function CorrectionWord({ before = '', wrong, fix, rest, tone = 'brand', size = 'hero', animate = false, label }: CorrectionWordProps) {
  const classes = ['cw', `cw--${tone}`, `cw--${size}`, animate ? 'cw--animate' : ''].filter(Boolean).join(' ');
  return (
    <span className={classes} role="img" aria-label={label}>
      {before ? <span aria-hidden="true">{before}</span> : null}
      <span className="cw__wrong" aria-hidden="true">
        {wrong}
        <svg className="cw__strike" viewBox="0 0 100 40" preserveAspectRatio="none">
          <path d="M4 26 C 30 14, 62 30, 96 12" />
        </svg>
        {fix ? <span className="cw__fix">{fix}</span> : null}
      </span>
      <span aria-hidden="true">{rest}</span>
    </span>
  );
}
