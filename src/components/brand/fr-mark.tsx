/** The FR team mark: a bold slanted FR on a deep blue tile, with a gold bar for the money raised. */
export function FrMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <defs>
        <linearGradient id="fr-tile" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1a6fc4" />
          <stop offset="1" stopColor="#00285e" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill="url(#fr-tile)" />
      <path d="M40 9 C30 13 14 10 0 22 V11 Q0 0 11 0 H29 Q40 0 40 11Z" fill="#fff" opacity="0.08" />
      <g transform="skewX(-9) translate(4.6 0)">
        <path d="M7 8 H18.5 V12.6 H12.4 V16.6 H17.6 V21 H12.4 V29 H7Z" fill="#fff" />
        <path
          fillRule="evenodd"
          d="M20.4 8 H26.6 C31 8 33.4 10.5 33.4 14.4 C33.4 17.3 32 19.3 29.6 20.2 L33.8 29 H28.3 L25.6 21.2 V29 H20.4Z M25.6 12.3 V16.9 H26.5 C28 16.9 28.6 16 28.6 14.6 C28.6 13.2 28 12.3 26.5 12.3Z"
          fill="#fff"
        />
      </g>
      <rect x="7" y="31.4" width="26" height="3.4" rx="1.7" fill="#ffc934" />
    </svg>
  );
}
