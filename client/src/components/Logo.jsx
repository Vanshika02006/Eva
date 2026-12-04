import { useId } from 'react';

/** Eva's mark: a soft sphere with a listening arc and a point of attention. */
export function LogoMark({ size = 28, className = '' }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className={className} aria-hidden>
      <defs>
        <linearGradient id={`g${id}`} x1="4" y1="3" x2="28" y2="30" gradientUnits="userSpaceOnUse">
          <stop stopColor="#b3a3ff" />
          <stop offset="0.55" stopColor="#7c66e0" />
          <stop offset="1" stopColor="#4f4bc4" />
        </linearGradient>
        <radialGradient id={`h${id}`} cx="11" cy="9" r="10" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="16" cy="16" r="15" fill={`url(#g${id})`} />
      <circle cx="16" cy="16" r="15" fill={`url(#h${id})`} />
      <path d="M9.5 17.2a6.5 6.5 0 0 0 13 0" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <circle cx="16" cy="11.4" r="2.1" fill="#fff" />
    </svg>
  );
}

export default function Logo({ size = 28, className = '', wordmark = true }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark size={size} />
      {wordmark && <span className="font-display text-[1.35em] leading-none tracking-tight">Eva</span>}
    </span>
  );
}
