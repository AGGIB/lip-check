interface IconProps {
  readonly size?: number;
  readonly className?: string;
}

const frame = (size: number, className?: string) =>
  ({ width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true, focusable: false, className }) as const;

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export function LockIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...frame(size, className)}>
      <path d="M7 10.5V8a5 5 0 0 1 10 0v2.5" {...stroke} />
      <rect x="4.5" y="10.5" width="15" height="11" rx="3" fill="currentColor" />
    </svg>
  );
}

export function CameraIcon({ size = 22, className }: IconProps) {
  return (
    <svg {...frame(size, className)}>
      <rect x="2.5" y="6" width="13.5" height="12" rx="3" {...stroke} />
      <path d="M16 10.5 21.5 7v10L16 13.5" {...stroke} />
    </svg>
  );
}

export function MicIcon({ size = 22, className }: IconProps) {
  return (
    <svg {...frame(size, className)}>
      <rect x="8.5" y="2.5" width="7" height="12" rx="3.5" {...stroke} />
      <path d="M5 11.5a7 7 0 0 0 14 0M12 18.5v3" {...stroke} />
    </svg>
  );
}

export function CloseIcon({ size = 22, className }: IconProps) {
  return (
    <svg {...frame(size, className)}>
      <path d="M6 6l12 12M18 6 6 18" {...stroke} strokeWidth={2.4} />
    </svg>
  );
}

export function CheckIcon({ size = 22, className }: IconProps) {
  return (
    <svg {...frame(size, className)}>
      <path d="M4.5 12.5 9.5 17.5 19.5 6.5" {...stroke} strokeWidth={3} />
    </svg>
  );
}

export function SoundIcon({ size = 22, className }: IconProps) {
  return (
    <svg {...frame(size, className)}>
      <path d="M4 9.5v5h3.5L12.5 19V5L7.5 9.5H4Z" fill="currentColor" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" />
      <path d="M16 9a4.2 4.2 0 0 1 0 6M18.6 6.2a8.2 8.2 0 0 1 0 11.6" {...stroke} />
    </svg>
  );
}
