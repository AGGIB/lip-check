import type { ReactNode } from 'react';
import type { SunMouth } from './demo';

interface SunFaceProps {
  /** Null: just smiles. */
  readonly mouth: SunMouth | null;
}

const WIDE = <path className="sun-face__hole" d="M33 60Q50 55 67 60Q65 79 50 79Q35 79 33 60Z" />;
const UPPER_TEETH = <path className="sun-face__teeth" d="M36.5 61Q50 57.5 63.5 61L62.5 66.5Q50 64 37.5 66.5Z" />;

/** Stands in for the learner until there is a camera. The mouth shows what the word needs, or what the accent does. */
const MOUTHS: Readonly<Record<SunMouth, ReactNode>> = {
  round: <ellipse className="sun-face__hole" cx="50" cy="67" rx="7.5" ry="8.5" />,
  tongue: (
    <>
      {WIDE}
      {UPPER_TEETH}
      <path className="sun-face__tongue" d="M41 68Q50 63.5 59 68L58 79Q50 86 42 79Z" />
    </>
  ),
  teeth: (
    <>
      {WIDE}
      {UPPER_TEETH}
      <path className="sun-face__teeth" d="M38 70Q50 67.5 62 70Q59 76.5 50 76.5Q41 76.5 38 70Z" />
    </>
  ),
  open: (
    <>
      <ellipse className="sun-face__hole" cx="50" cy="68" rx="11" ry="12.5" />
      <path className="sun-face__tongue" d="M42 75Q50 69 58 75Q55 80.5 50 80.5Q45 80.5 42 75Z" />
    </>
  ),
  // The back of the tongue is up at the palate, and it scratches.
  cough: (
    <>
      <path className="sun-face__hole" d="M31 63Q50 50 69 63Q68 83 50 83Q32 83 31 63Z" />
      <path className="sun-face__tongue" d="M36 76Q39 63 50 66Q61 63 64 76Q58 83 50 83Q42 83 36 76Z" />
      <path className="sun-face__line" d="M74 60l7 -4M76 68h8M74 76l7 4" />
    </>
  ),
  closed: <path className="sun-face__line" d="M39 67.5Q50 63.5 61 67.5M42 74Q50 77 58 74" />,
  // The upper teeth lie on the lower lip.
  buzz: (
    <>
      <path className="sun-face__hole" d="M35 62Q50 57 65 62Q63 73 50 73Q37 73 35 62Z" />
      <path className="sun-face__teeth" d="M37.5 62.5Q50 58.5 62.5 62.5L61 71.5Q50 73.5 39 71.5Z" />
      <path className="sun-face__line" d="M38 75Q50 80 62 75" />
    </>
  ),
};

export function SunFace({ mouth }: SunFaceProps) {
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
      {mouth ? MOUTHS[mouth] : <path className="sun-face__line" d="M37 62Q50 74 63 62" />}
    </svg>
  );
}
