interface SunFaceProps {
  /** Null: just smiles. */
  readonly says: string | null;
}

/** Stands in for the learner until there is a camera. The mouth shows what the word needs. */
function Mouth({ says }: SunFaceProps) {
  if (!says) return <path className="sun-face__line" d="M37 62Q50 74 63 62" />;
  if (says.startsWith('w')) {
    return <ellipse className="sun-face__hole" cx="50" cy="67" rx="7.5" ry="8.5" />;
  }
  const tongueOut = says.startsWith('th');
  return (
    <>
      <path className="sun-face__hole" d="M33 60Q50 55 67 60Q65 79 50 79Q35 79 33 60Z" />
      <path className="sun-face__teeth" d="M36.5 61Q50 57.5 63.5 61L62.5 66.5Q50 64 37.5 66.5Z" />
      {tongueOut ? <path className="sun-face__tongue" d="M41 68Q50 63.5 59 68L58 79Q50 86 42 79Z" /> : <path className="sun-face__teeth" d="M38 70Q50 67.5 62 70Q59 76.5 50 76.5Q41 76.5 38 70Z" />}
    </>
  );
}

export function SunFace({ says }: SunFaceProps) {
  return (
    <svg className="sun__face" viewBox="0 0 100 100" aria-hidden="true">
      <g className="sun-face__cheeks">
        <circle cx="23" cy="58" r="8" />
        <circle cx="77" cy="58" r="8" />
      </g>
      <g className="sun-face__eyes">
        <ellipse cx="34" cy="42" rx="5.5" ry="8" />
        <ellipse cx="66" cy="42" rx="5.5" ry="8" />
        <circle cx="36" cy="38.5" r="2.2" fill="#fff" />
        <circle cx="68" cy="38.5" r="2.2" fill="#fff" />
      </g>
      <Mouth says={says} />
    </svg>
  );
}
