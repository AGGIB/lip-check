import './correction-word.css';

interface CorrectionWordProps {
  /** Letters that were said wrong, e.g. "V" in "VELL". */
  readonly wrong: string;
  /** What they should have been, e.g. "W". Omit to show only the strike. */
  readonly fix?: string;
  /** The rest of the word after the wrong letters, e.g. "ELL". */
  readonly rest: string;
  /** brand: orange marker on paper; bad: a mistake (red strike, green fix); inverse: on an orange surface. */
  readonly tone?: 'brand' | 'bad' | 'inverse';
  readonly size?: 'hero' | 'title';
  readonly animate?: boolean;
  readonly label: string;
}

/**
 * A teacher's correction: the wrong letters struck through with a marker, the right ones written above.
 * It is Lip Check's core idea in one glyph, reused on the intro, the verdict and the share clip.
 */
export function CorrectionWord({ wrong, fix, rest, tone = 'brand', size = 'hero', animate = false, label }: CorrectionWordProps) {
  const classes = ['cw', `cw--${tone}`, `cw--${size}`, animate ? 'cw--animate' : ''].filter(Boolean).join(' ');
  return (
    <span className={classes} role="img" aria-label={label}>
      <span className="cw__wrong" aria-hidden="true">
        {wrong}
        <svg className="cw__strike" viewBox="0 0 100 40" preserveAspectRatio="none">
          <path d="M4 26 C 30 14, 62 30, 96 12" pathLength={1} />
        </svg>
        {fix ? <span className="cw__fix">{fix}</span> : null}
      </span>
      <span aria-hidden="true">{rest}</span>
    </span>
  );
}
