/** The FR team mark: a bold slanted FR, centered, lying on a pile of cash, on a deep blue tile. */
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
      <g transform="translate(19.4 26.7) scale(0.82) skewX(-9) translate(-20.4 -29)">
        <path d="M7 8 H18.5 V12.6 H12.4 V16.6 H17.6 V21 H12.4 V29 H7Z" fill="#fff" />
        <path
          fillRule="evenodd"
          d="M20.4 8 H26.6 C31 8 33.4 10.5 33.4 14.4 C33.4 17.3 32 19.3 29.6 20.2 L33.8 29 H28.3 L25.6 21.2 V29 H20.4Z M25.6 12.3 V16.9 H26.5 C28 16.9 28.6 16 28.6 14.6 C28.6 13.2 28 12.3 26.5 12.3Z"
          fill="#fff"
        />
      </g>
      {/* the pile */}
      {[
        { x: 5.5, y: 32.6, w: 29 },
        { x: 7.2, y: 29.6, w: 25.6 },
        { x: 9.4, y: 26.6, w: 21.2 },
      ].map((b, i) => (
        <g key={i}>
          <rect x={b.x} y={b.y} width={b.w} height={3.2} rx={1} fill={i === 1 ? "#34c898" : "#3dd6a3"} stroke="#0f7a5a" strokeWidth={0.6} />
          <circle cx={b.x + b.w / 2} cy={b.y + 1.6} r={0.9} fill="none" stroke="#0f7a5a" strokeWidth={0.5} />
        </g>
      ))}
      <circle cx={7.6} cy={29.6} r={2.3} fill="#ffc934" stroke="#c98f00" strokeWidth={0.6} />
      <circle cx={33} cy={28.4} r={2} fill="#ffd95c" stroke="#c98f00" strokeWidth={0.6} />
    </svg>
  );
}
