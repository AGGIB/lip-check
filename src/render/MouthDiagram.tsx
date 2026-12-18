import type { ArticulationClass } from '../lips/types';

interface MouthDiagramProps {
  readonly shape: ArticulationClass;
  readonly title: string;
  readonly className?: string;
}

const LIP = '#E9907C';
const LIP_EDGE = '#B85C4B';
const TEETH = '#FFFDF8';
const TEETH_EDGE = '#DCCFC2';
const CAVITY = '#3B1E19';
const TONGUE = '#EE6A7B';

/** Front-view mouth illustrations of the target shapes (160×100). Drawn, not photographed, so they read at a glance. */
function Shape({ shape }: { readonly shape: ArticulationClass }) {
  switch (shape) {
    case 'round':
      return (
        <g>
          <ellipse cx="80" cy="50" rx="30" ry="27" fill={LIP} stroke={LIP_EDGE} strokeWidth="2" />
          <ellipse cx="80" cy="50" rx="12" ry="11" fill={CAVITY} />
          <path d="M58 38 Q80 30 102 38" stroke={LIP_EDGE} strokeWidth="1.5" fill="none" opacity="0.5" />
        </g>
      );
    case 'lipTeeth':
      return (
        <g>
          <path d="M22 46 Q50 22 80 32 Q110 22 138 46 Q110 46 80 46 Q50 46 22 46 Z" fill={LIP} stroke={LIP_EDGE} strokeWidth="2" />
          <rect x="52" y="45" width="56" height="12" rx="4" fill={TEETH} stroke={TEETH_EDGE} strokeWidth="1.5" />
          <path d="M66 45 V57 M80 45 V57 M94 45 V57" stroke={TEETH_EDGE} strokeWidth="1.2" />
          <path d="M26 50 Q80 72 134 50 Q110 62 80 63 Q50 62 26 50 Z" fill={LIP} stroke={LIP_EDGE} strokeWidth="2" />
        </g>
      );
    case 'dental':
      return (
        <g>
          <path d="M20 44 Q50 22 80 32 Q110 22 140 44 Q80 40 20 44 Z" fill={LIP} stroke={LIP_EDGE} strokeWidth="2" />
          <path d="M28 46 Q80 42 132 46 Q132 62 80 64 Q28 62 28 46 Z" fill={CAVITY} />
          <rect x="54" y="44" width="52" height="9" rx="3" fill={TEETH} stroke={TEETH_EDGE} strokeWidth="1.2" />
          <ellipse cx="80" cy="57" rx="18" ry="7" fill={TONGUE} />
          <rect x="56" y="59" width="48" height="7" rx="3" fill={TEETH} stroke={TEETH_EDGE} strokeWidth="1.2" />
          <path d="M24 66 Q80 86 136 66 Q80 70 24 66 Z" fill={LIP} stroke={LIP_EDGE} strokeWidth="2" />
        </g>
      );
    case 'spread':
      return (
        <g>
          <path d="M8 48 Q44 28 80 36 Q116 28 152 48 Q80 44 8 48 Z" fill={LIP} stroke={LIP_EDGE} strokeWidth="2" />
          <path d="M16 48 Q80 45 144 48 Q80 56 16 48 Z" fill={TEETH} stroke={TEETH_EDGE} strokeWidth="1.2" />
          <path d="M10 50 Q80 74 150 50 Q80 60 10 50 Z" fill={LIP} stroke={LIP_EDGE} strokeWidth="2" />
        </g>
      );
    default:
      return (
        <g>
          <path d="M24 50 Q52 30 80 38 Q108 30 136 50 Q80 52 24 50 Z" fill={LIP} stroke={LIP_EDGE} strokeWidth="2" />
          <path d="M24 50 Q80 76 136 50 Q80 52 24 50 Z" fill={LIP} stroke={LIP_EDGE} strokeWidth="2" />
        </g>
      );
  }
}

export function MouthDiagram({ shape, title, className }: MouthDiagramProps) {
  return (
    <svg viewBox="0 0 160 100" className={className} {...(title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true })}>
      {title ? <title>{title}</title> : null}
      <Shape shape={shape} />
    </svg>
  );
}
