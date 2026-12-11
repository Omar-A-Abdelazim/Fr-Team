// The FR guy who stars in the cartoon scenes after a team mail is sent: blue IEEE cap, dark shades, gold FR chain.
// Flat shapes with fixed colors so he reads the same on light and dark.

export const C = {
  skin: "#c98a5e",
  skinShade: "#a96d45",
  skinLight: "#dba077",
  hair: "#1b1410",
  beard: "#2a1d16",
  cap: "#1d6fb8",
  capDark: "#124e85",
  capLight: "#3a8ad0",
  gold: "#ffc934",
  goldDark: "#d49400",
  shade: "#0a1430",
  lens: "#4cc3f2",
  tee: "#4cc3f2",
  teeDark: "#2a9fd2",
  cash: "#3dd6a3",
  cashDark: "#178a66",
  cashLight: "#6fe6be",
  mouth: "#5a2a22",
};

export type Mood = "cool" | "shock" | "ko" | "grin";

/** Head centered on (0,0), about 50 wide from ear to ear. */
export function Head({ mood = "cool" }: { mood?: Mood }) {
  return (
    <g>
      {/* neck */}
      <path d="M-8 14 H8 V26 Q0 30 -8 26Z" fill={C.skinShade} />
      {/* ears */}
      <ellipse cx={-19} cy={2} rx={4.2} ry={5.6} fill={C.skin} />
      <ellipse cx={19} cy={2} rx={4.2} ry={5.6} fill={C.skin} />
      <path d="M-20 0 q1.5 2 0 4 M20 0 q-1.5 2 0 4" stroke={C.skinShade} strokeWidth={1.2} fill="none" strokeLinecap="round" />
      {/* face: soft jaw */}
      <path d="M-18 -6 C-18 -20 18 -20 18 -6 V4 C18 14 10 21 0 21 C-10 21 -18 14 -18 4Z" fill={C.skin} />
      {/* side fade */}
      <path d="M-18 -6 V2 L-16 -2 V-8Z M18 -6 V2 L16 -2 V-8Z" fill={C.hair} opacity={0.85} />
      {/* stubble along the jaw */}
      <path d="M-15 6 C-13 15 -6 19.5 0 19.5 C6 19.5 13 15 15 6 C12 12 7 15 0 15 C-7 15 -12 12 -15 6Z" fill={C.beard} opacity={0.38} />
      {/* brows */}
      {mood === "shock" ? (
        <path d="M-13 -11 Q-8 -14 -4 -12 M4 -12 Q8 -14 13 -11" stroke={C.hair} strokeWidth={2.4} fill="none" strokeLinecap="round" />
      ) : (
        <path d="M-13 -9 Q-8 -11 -4 -9.5 M4 -10.5 Q9 -12 13 -9.5" stroke={C.hair} strokeWidth={2.4} fill="none" strokeLinecap="round" />
      )}
      {/* eyes or shades */}
      {mood === "shock" ? (
        <>
          {[-1, 1].map((s) => (
            <g key={s}>
              <ellipse cx={s * 7.5} cy={-3} rx={4.6} ry={5.2} fill="#fff" />
              <circle cx={s * 7.5} cy={-2.5} r={2} fill={C.hair} />
            </g>
          ))}
          <path d="M-14 -9 L-17 -12" stroke={C.shade} strokeWidth={0} />
        </>
      ) : (
        <>
          <path d="M-17 -7 H17 V-4 C17 2 14 4.5 9.5 4.5 C5 4.5 3 2 2 -2 H-2 C-3 2 -5 4.5 -9.5 4.5 C-14 4.5 -17 2 -17 -4Z" fill={C.shade} />
          <path d="M-17 -6 L-20 -4 M17 -6 L20 -4" stroke={C.shade} strokeWidth={1.8} strokeLinecap="round" />
          {mood === "ko" ? (
            <path d="M-12 -4l5 4m0-4l-5 4M7 -4l5 4m0-4l-5 4" stroke="#fff" strokeWidth={1.6} strokeLinecap="round" />
          ) : (
            <>
              <path d="M-14 -4.5 L-9 -4.5" stroke={C.lens} strokeWidth={1.8} strokeLinecap="round" />
              <path d="M5 -4.5 L10 -4.5" stroke={C.lens} strokeWidth={1.8} strokeLinecap="round" />
              <path d="M-13 -1.2 L-11 -1.2 M6 -1.2 L8 -1.2" stroke={C.lens} strokeWidth={1.2} strokeLinecap="round" opacity={0.6} />
            </>
          )}
        </>
      )}
      {/* nose */}
      <path d="M0 0 Q-1.5 6 -3.4 8 Q0 9.6 2.6 8.2" fill="none" stroke={C.skinShade} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
      {/* mouth */}
      {mood === "shock" ? (
        <ellipse cx={0} cy={13.5} rx={3.6} ry={4} fill={C.mouth} />
      ) : mood === "ko" ? (
        <path d="M-5 13.5 Q0 11 5 13.5" stroke={C.mouth} strokeWidth={2} fill="none" strokeLinecap="round" />
      ) : mood === "grin" ? (
        <>
          <path d="M-7 11 Q0 18 8 10.5 Q0 13.5 -7 11Z" fill="#fff" stroke={C.mouth} strokeWidth={1.4} strokeLinejoin="round" />
        </>
      ) : (
        <path d="M-5 12.5 Q1 15 7 10.5" stroke={C.mouth} strokeWidth={2} fill="none" strokeLinecap="round" />
      )}
      {/* cap: crown, panel seam, button, curved brim */}
      <path d="M-20 -8 C-21 -30 21 -30 20 -8 Z" fill={C.cap} />
      <path d="M-20 -8 C-21 -30 0 -31 0 -27 C-6 -26 -12 -18 -14 -8Z" fill={C.capLight} opacity={0.55} />
      <path d="M0 -27 Q3 -18 2 -8" stroke={C.capDark} strokeWidth={1} fill="none" />
      <circle cx={0} cy={-27.5} r={1.8} fill={C.capDark} />
      <path d="M-23 -8 H18 Q31 -8 33 -5 Q27 -1.5 14 -3.4 H-20 Q-23.5 -4 -23 -8Z" fill={C.capDark} />
      <text x={-2} y={-12.4} textAnchor="middle" fontSize={8.6} fontWeight={900} fill={C.gold} fontFamily="Montserrat,Arial,Helvetica,sans-serif" letterSpacing={0.3}>IEEE</text>
    </g>
  );
}

/** Gold rope chain with the FR medallion, centered at the collar (0,0). */
export function Chain({ w = 13 }: { w?: number }) {
  return (
    <g>
      <path d={`M${-w} 0 Q0 ${w * 1.05} ${w} 0`} fill="none" stroke={C.goldDark} strokeWidth={3.4} strokeLinecap="round" />
      <path d={`M${-w} 0 Q0 ${w * 1.05} ${w} 0`} fill="none" stroke={C.gold} strokeWidth={2.4} strokeLinecap="round" strokeDasharray="2.2 1.6" />
      <circle cx={0} cy={w * 0.62 + 6} r={6.4} fill={C.gold} stroke={C.goldDark} strokeWidth={1.3} />
      <text x={0} y={w * 0.62 + 8.6} textAnchor="middle" fontSize={7} fontWeight={900} fill="#7a5200" fontFamily="Montserrat,Arial,Helvetica,sans-serif">FR</text>
    </g>
  );
}
