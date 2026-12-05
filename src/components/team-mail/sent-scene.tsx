"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";

// A short cartoon that plays after a team mail goes out: one little scene per kind of mail.
// Drawn on a fixed 400x220 stage and scaled to fit. Taps, Escape or the timer close it.

const W = 400;
const H = 220;
const GROUND = 188;
const SKIN = "#f3c7a0";
const HAIR = "#14233f";
const SHIRT = "#4cc3f2";
const PANTS = "#1c3d73";
const GOLD = "#ffc934";
const RED = "#f0524f";

const loop = { repeat: Infinity, repeatType: "reverse" as const, ease: "easeInOut" as const };
const fill = { transformBox: "fill-box" as const };

type Mood = "calm" | "wide" | "dead";

/** The teammate. Origin is the middle of the feet. Pass `legs="run"` for a sprint, "none" when seated. */
function Guy({ mood = "calm", legs = "stand", sweat = false, arms = 0 }: { mood?: Mood; legs?: "stand" | "run" | "none"; sweat?: boolean; arms?: number }) {
  return (
    <g>
      {legs !== "none" &&
        [-1, 1].map((s) => (
          <motion.rect
            key={s}
            x={s * 6 - 4}
            y={-40}
            width={8}
            height={40}
            rx={4}
            fill={PANTS}
            style={{ ...fill, originX: 0.5, originY: 0 }}
            animate={legs === "run" ? { rotate: s > 0 ? [-38, 38] : [38, -38] } : { rotate: 0 }}
            transition={legs === "run" ? { duration: 0.18, ...loop } : undefined}
          />
        ))}
      <rect x={-13} y={-74} width={26} height={38} rx={9} fill={SHIRT} />
      {[-1, 1].map((s) => (
        <motion.rect
          key={s}
          x={s * 15 - 3.5}
          y={-70}
          width={7}
          height={28}
          rx={3.5}
          fill={SHIRT}
          style={{ ...fill, originX: 0.5, originY: 0 }}
          animate={{ rotate: legs === "run" ? (s > 0 ? [-50, 50] : [50, -50]) : s * (14 - arms) }}
          transition={legs === "run" ? { duration: 0.18, ...loop } : { duration: 0.2 }}
        />
      ))}
      <circle cx={0} cy={-90} r={16} fill={SKIN} />
      <path d="M-16 -92 C-16 -112 16 -112 16 -92 C10 -100 -6 -102 -16 -92Z" fill={HAIR} />
      {mood === "dead" ? (
        <path d="M-9 -92l5 5m0-5l-5 5M4 -92l5 5m0-5l-5 5" stroke={HAIR} strokeWidth={2} strokeLinecap="round" />
      ) : (
        <>
          <circle cx={-6} cy={-89} r={mood === "wide" ? 3.4 : 2.2} fill={mood === "wide" ? "#fff" : HAIR} stroke={HAIR} strokeWidth={mood === "wide" ? 1.2 : 0} />
          <circle cx={6} cy={-89} r={mood === "wide" ? 3.4 : 2.2} fill={mood === "wide" ? "#fff" : HAIR} stroke={HAIR} strokeWidth={mood === "wide" ? 1.2 : 0} />
          {mood === "wide" && (
            <>
              <circle cx={-6} cy={-89} r={1.2} fill={HAIR} />
              <circle cx={6} cy={-89} r={1.2} fill={HAIR} />
            </>
          )}
        </>
      )}
      {mood === "wide" ? <ellipse cx={0} cy={-80} rx={4} ry={3} fill="#8a3b3b" /> : mood === "dead" ? <path d="M-5 -79h10" stroke={HAIR} strokeWidth={2} strokeLinecap="round" /> : <path d="M-5 -81q5 5 10 0" stroke={HAIR} strokeWidth={2} fill="none" strokeLinecap="round" />}
      {sweat &&
        [0, 1].map((i) => (
          <motion.path
            key={i}
            d="M0 0q-4 6 0 9q4-3 0-9z"
            fill="#8fd8ff"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 0], y: [-112, -96, -84], x: i ? 22 : -24 }}
            transition={{ duration: 0.7, repeat: Infinity, delay: i * 0.3 }}
          />
        ))}
    </g>
  );
}

const Floor = () => <rect x={20} y={GROUND} width={360} height={4} rx={2} fill="currentColor" opacity={0.18} />;

function Desk({ children }: { children?: ReactNode }) {
  return (
    <g>
      <rect x={110} y={GROUND - 54} width={180} height={8} rx={3} fill="#2f4f87" />
      <rect x={122} y={GROUND - 46} width={7} height={46} fill="#2f4f87" />
      <rect x={271} y={GROUND - 46} width={7} height={46} fill="#2f4f87" />
      {children}
    </g>
  );
}

function Laptop() {
  return (
    <g transform={`translate(200 ${GROUND - 54})`}>
      <path d="M-26 0 -22 -34h44L26 0z" fill="#dfe9f7" />
      <path d="M-18 -8h36M-16 -16h22M-16 -24h30" stroke="#4cc3f2" strokeWidth={2.5} strokeLinecap="round" />
      <rect x={-32} y={0} width={64} height={5} rx={2.5} fill="#9fb4d3" />
    </g>
  );
}

function Envelope({ x = 0, y = 0, rotate = 0, scale = 1 }: { x?: number; y?: number; rotate?: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}>
      <rect x={-15} y={-10} width={30} height={20} rx={3} fill="#fff" stroke="#9fb4d3" strokeWidth={1.5} />
      <path d="M-15 -8 0 3 15 -8" fill="none" stroke={GOLD} strokeWidth={2} strokeLinejoin="round" />
    </g>
  );
}

// ---- the six scenes ----------------------------------------------------------

const T = 4.4;

/** New task: sprints in, a sign lands, he freezes and flops. */
function RunScene() {
  return (
    <>
      <Floor />
      <motion.g
        initial={{ x: -40, y: GROUND, rotate: 0 }}
        animate={{ x: [-40, 160, 160, 160, 160], rotate: [0, 0, -6, 0, 84], y: GROUND }}
        transition={{ duration: T, times: [0, 0.3, 0.36, 0.62, 0.78], ease: "easeOut" }}
        style={{ ...fill, originX: 0.5, originY: 1 }}
      >
        <motion.g animate={{ opacity: [1, 1, 0, 0] }} transition={{ duration: T, times: [0, 0.3, 0.31, 1] }}>
          <Guy legs="run" />
        </motion.g>
        <motion.g initial={{ opacity: 0 }} animate={{ opacity: [0, 0, 1, 1, 0] }} transition={{ duration: T, times: [0, 0.3, 0.31, 0.62, 0.63] }}>
          <Guy legs="stand" mood="wide" sweat arms={-6} />
        </motion.g>
        <motion.g initial={{ opacity: 0 }} animate={{ opacity: [0, 0, 1] }} transition={{ duration: T, times: [0, 0.62, 0.63] }}>
          <Guy legs="stand" mood="dead" />
        </motion.g>
      </motion.g>
      <motion.g initial={{ y: -120, opacity: 0 }} animate={{ y: [-120, -120, 0, -10, 0], opacity: [0, 1, 1, 1, 1] }} transition={{ duration: T, times: [0, 0.3, 0.4, 0.45, 0.5] }}>
        <g transform={`translate(262 ${GROUND - 58})`}>
          <rect x={-3} y={0} width={6} height={58} fill="#9fb4d3" />
          <rect x={-46} y={-40} width={92} height={46} rx={7} fill={GOLD} />
          <text x={0} y={-20} textAnchor="middle" fontSize={15} fontWeight={800} fill="#071a33">NEW</text>
          <text x={0} y={-3} textAnchor="middle" fontSize={15} fontWeight={800} fill="#071a33">TASK!</text>
        </g>
      </motion.g>
      {[0, 1, 2].map((i) => (
        <motion.text key={i} x={140 + i * 14} y={GROUND - 112} fontSize={14} fill={GOLD} initial={{ opacity: 0 }} animate={{ opacity: [0, 0, 1, 0], y: [GROUND - 112, GROUND - 112, GROUND - 128 - i * 6, GROUND - 140] }} transition={{ duration: T, times: [0, 0.76, 0.84, 1] }}>
          ★
        </motion.text>
      ))}
    </>
  );
}

/** Email task: he types and envelopes leave the laptop. */
function TypeScene() {
  return (
    <>
      <Floor />
      <Desk>
        <Laptop />
      </Desk>
      <g transform={`translate(160 ${GROUND - 4})`}>
        <rect x={-20} y={-24} width={40} height={6} rx={3} fill="#2f4f87" />
        <Guy legs="none" arms={4} />
      </g>
      {[0, 1, 2, 3, 4].map((i) => (
        <motion.g key={i} initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0], x: [205, 250 + i * 26, 300 + i * 20, 340 + i * 12], y: [GROUND - 80, GROUND - 130 - (i % 2) * 18, GROUND - 170, GROUND - 200], rotate: [0, -10 + i * 6, 8, 14] }} transition={{ duration: 1.5, delay: 0.5 + i * 0.55, times: [0, 0.2, 0.7, 1], repeat: 0 }}>
          <Envelope scale={0.9} />
        </motion.g>
      ))}
    </>
  );
}

/** Deadline: he tries a laptop, then papers, then the phone, while the clock races. Then he gives in. */
function TryEverythingScene() {
  const swap = (a: number, b: number) => ({ initial: { opacity: 0 }, animate: { opacity: [0, 1, 1, 0] }, transition: { duration: T, times: [a, a + 0.01, b, b + 0.01] } });
  return (
    <>
      <Floor />
      <g transform="translate(330 50)">
        <circle r={30} fill="#fff" stroke="#9fb4d3" strokeWidth={4} />
        {[0, 90, 180, 270].map((a) => (
          <rect key={a} x={-1.5} y={-26} width={3} height={6} fill="#9fb4d3" transform={`rotate(${a})`} />
        ))}
        <motion.rect x={-1.5} y={-24} width={3} height={24} rx={1.5} fill={RED} style={{ ...fill, originX: 0.5, originY: 1 }} animate={{ rotate: 1440 }} transition={{ duration: T, ease: "linear" }} />
        <motion.rect x={-2} y={-16} width={4} height={16} rx={2} fill="#14233f" style={{ ...fill, originX: 0.5, originY: 1 }} animate={{ rotate: 240 }} transition={{ duration: T, ease: "linear" }} />
      </g>
      <Desk>
        <motion.g {...swap(0, 0.3)}><Laptop /></motion.g>
        <motion.g {...swap(0.3, 0.58)}>
          {[0, 1, 2, 3].map((i) => (
            <motion.rect key={i} x={170 + i * 14} y={GROUND - 66} width={26} height={34} rx={2} fill="#fff" stroke="#9fb4d3" animate={{ y: [GROUND - 66, GROUND - 78 - i * 6, GROUND - 66], rotate: [0, i % 2 ? 12 : -12, 0] }} transition={{ duration: 0.4, repeat: Infinity, delay: i * 0.08 }} />
          ))}
        </motion.g>
        <motion.g {...swap(0.58, 0.8)}>
          <motion.rect x={192} y={GROUND - 92} width={20} height={38} rx={4} fill="#14233f" stroke="#9fb4d3" strokeWidth={2} animate={{ rotate: [-6, 6] }} transition={{ duration: 0.14, ...loop }} style={fill} />
        </motion.g>
      </Desk>
      <g transform={`translate(160 ${GROUND - 4})`}>
        <rect x={-20} y={-24} width={40} height={6} rx={3} fill="#2f4f87" />
        <motion.g animate={{ opacity: [1, 1, 0] }} transition={{ duration: T, times: [0, 0.8, 0.81] }}>
          <Guy legs="none" mood="wide" sweat arms={6} />
        </motion.g>
        <motion.g initial={{ opacity: 0 }} animate={{ opacity: [0, 0, 1], y: [0, 0, 8] }} transition={{ duration: T, times: [0, 0.8, 0.9] }}>
          <Guy legs="none" mood="dead" />
        </motion.g>
      </g>
    </>
  );
}

/** Meeting: a call window fills with little faces while he waves. */
function MeetScene() {
  return (
    <>
      <Floor />
      <g transform="translate(230 28)">
        <rect width={140} height={110} rx={10} fill="#dfe9f7" stroke="#9fb4d3" strokeWidth={3} />
        {[0, 1, 2, 3].map((i) => {
          const cx = 36 + (i % 2) * 68;
          const cy = 36 + Math.floor(i / 2) * 46;
          return (
            <motion.g key={i} initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.6 + i * 0.5, type: "spring", stiffness: 260, damping: 14 }} style={{ ...fill }}>
              <circle cx={cx} cy={cy} r={17} fill={["#f3c7a0", "#d9a37a", "#f6d6b8", "#c58b62"][i]} />
              <path d={`M${cx - 17} ${cy - 2} C${cx - 17} ${cy - 24} ${cx + 17} ${cy - 24} ${cx + 17} ${cy - 2} C${cx + 8} ${cy - 12} ${cx - 8} ${cy - 12} ${cx - 17} ${cy - 2}Z`} fill={["#14233f", "#5a3a22", "#14233f", "#2b1a12"][i]} />
              <circle cx={cx - 5} cy={cy + 2} r={2} fill="#14233f" />
              <circle cx={cx + 5} cy={cy + 2} r={2} fill="#14233f" />
              <path d={`M${cx - 5} ${cy + 8}q5 5 10 0`} stroke="#14233f" strokeWidth={2} fill="none" strokeLinecap="round" />
            </motion.g>
          );
        })}
      </g>
      <motion.g initial={{ x: -50 }} animate={{ x: 110 }} transition={{ duration: 0.9, ease: "easeOut" }} style={{ y: GROUND }}>
        <Guy legs="stand" />
        <motion.g style={{ ...fill, originX: 0.5, originY: 0 }} animate={{ rotate: [0, -150, -120, -150, -120] }} transition={{ duration: 3.4, delay: 0.8 }}>
          <rect x={12} y={-70} width={7} height={28} rx={3.5} fill={SHIRT} />
        </motion.g>
      </motion.g>
      <motion.g initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.1 }}>
        <rect x={140} y={50} width={76} height={34} rx={12} fill="#fff" stroke="#9fb4d3" strokeWidth={2} />
        <path d="M156 84 148 98 172 84z" fill="#fff" stroke="#9fb4d3" strokeWidth={2} />
        <text x={178} y={72} textAnchor="middle" fontSize={15} fontWeight={800} fill="#14233f">Hi all!</text>
      </motion.g>
    </>
  );
}

/** Warning: asleep at the desk until a loud red envelope lands. He jolts up and tips over. */
function AlarmScene() {
  return (
    <>
      <Floor />
      <Desk><Laptop /></Desk>
      <motion.g animate={{ rotate: [0, 0, -16, 4, 0], y: [0, 0, -6, 0, 0] }} transition={{ duration: T, times: [0, 0.4, 0.46, 0.6, 1] }} style={{ ...fill, originX: 0.5, originY: 1 }}>
        <g transform={`translate(160 ${GROUND - 4})`}>
          <rect x={-20} y={-24} width={40} height={6} rx={3} fill="#2f4f87" />
          <motion.g animate={{ opacity: [1, 1, 0] }} transition={{ duration: T, times: [0, 0.4, 0.41] }}>
            <motion.g animate={{ rotate: [0, 8, 0] }} transition={{ duration: 1.4, repeat: Infinity }} style={{ ...fill, originX: 0.5, originY: 1 }}>
              <Guy legs="none" />
            </motion.g>
          </motion.g>
          <motion.g initial={{ opacity: 0 }} animate={{ opacity: [0, 0, 1] }} transition={{ duration: T, times: [0, 0.4, 0.41] }}>
            <Guy legs="none" mood="wide" sweat arms={-8} />
          </motion.g>
        </g>
      </motion.g>
      {[0, 1, 2].map((i) => (
        <motion.text key={i} x={175 + i * 14} y={GROUND - 112} fontSize={16 - i * 2} fontWeight={800} fill="#9fb4d3" initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0], y: [GROUND - 112, GROUND - 140] }} transition={{ duration: 1.4, delay: i * 0.4, repeat: 1 }}>
          z
        </motion.text>
      ))}
      <motion.g initial={{ x: 330, y: -60, opacity: 0, rotate: 20 }} animate={{ x: [330, 250, 250], y: [-60, GROUND - 100, GROUND - 96], opacity: [0, 1, 1], rotate: [20, -8, 0] }} transition={{ duration: T, times: [0, 0.4, 0.46], ease: "easeIn" }}>
        <Envelope scale={2.2} />
        <rect x={-33} y={-22} width={66} height={44} rx={7} fill={RED} />
        <path d="M-33 -18 0 6 33 -18" fill="none" stroke="#fff" strokeWidth={3} strokeLinejoin="round" />
        <text y={-26} textAnchor="middle" fontSize={22} fontWeight={800} fill={RED}>!</text>
      </motion.g>
      <motion.g animate={{ rotate: [-14, 14] }} transition={{ duration: 0.09, ...loop, delay: T * 0.4 }} initial={{ opacity: 0 }} style={{ ...fill }}>
        <motion.g animate={{ opacity: [0, 0, 1] }} transition={{ duration: T, times: [0, 0.4, 0.41] }}>
          <circle cx={318} cy={GROUND - 120} r={5} fill={RED} />
          <path d="M310 -4 H326" stroke={RED} strokeWidth={3} strokeLinecap="round" transform={`translate(0 ${GROUND - 112})`} />
        </motion.g>
      </motion.g>
    </>
  );
}

/** Anything else: he throws a paper plane. */
function PlaneScene() {
  return (
    <>
      <Floor />
      <motion.g initial={{ x: 120, y: GROUND }}>
        <Guy legs="stand" arms={-4} />
      </motion.g>
      <motion.g initial={{ x: 140, y: GROUND - 80, rotate: -20, opacity: 0 }} animate={{ x: [140, 200, 290, 420], y: [GROUND - 80, GROUND - 130, GROUND - 150, GROUND - 190], rotate: [-20, -8, -14, -22], opacity: [0, 1, 1, 1] }} transition={{ duration: 2.4, delay: 0.5, times: [0, 0.3, 0.7, 1], ease: "easeInOut" }}>
        <path d="M-18 4 18 -10 6 14 0 4z" fill="#fff" stroke="#9fb4d3" strokeWidth={1.5} strokeLinejoin="round" />
        <path d="M0 4 18 -10" stroke={SHIRT} strokeWidth={2} />
      </motion.g>
    </>
  );
}

const SCENES: Record<string, { Scene: () => ReactNode; title: string }> = {
  new_task: { Scene: RunScene, title: "New task is out. They're already running." },
  mails_task: { Scene: TypeScene, title: "Email task is out. Time to write." },
  deadline: { Scene: TryEverythingScene, title: "Reminder sent. Everything is being tried." },
  meeting: { Scene: MeetScene, title: "Invite sent. The call is filling up." },
  warning: { Scene: AlarmScene, title: "Warning sent. Someone just woke up." },
};

export type SceneProps = { kind: string; line: string; onDone: () => void };

/** Plays the scene for `kind` in the middle of the screen. */
export function SentScene({ kind, line, onDone }: SceneProps) {
  const reduce = !!useReducedMotion();
  const { Scene, title } = SCENES[kind] ?? { Scene: PlaneScene, title: "Sent. Off it goes." };

  useEffect(() => {
    const t = setTimeout(onDone, reduce ? 2200 : (T + 1.4) * 1000);
    const key = (e: KeyboardEvent) => e.key === "Escape" && onDone();
    document.addEventListener("keydown", key);
    return () => {
      clearTimeout(t);
      document.removeEventListener("keydown", key);
    };
  }, [onDone, reduce]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      <motion.div
        key="scene"
        role="status"
        aria-live="polite"
        className="fixed inset-0 z-[90] grid place-items-center bg-[#071a33]/60 p-4 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onDone}
      >
        <motion.div initial={{ y: 16, scale: 0.97 }} animate={{ y: 0, scale: 1 }} className="w-full max-w-md overflow-hidden rounded-3xl border border-line bg-raised text-center text-muted shadow-2xl">
          {reduce ? (
            <div className="grid h-40 place-items-center text-mint">
              <Check className="size-14" strokeWidth={3} aria-hidden />
            </div>
          ) : (
            <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" aria-hidden>
              <Scene />
            </svg>
          )}
          <div className="border-t border-line px-5 py-4 text-fg">
            <p className="font-display text-xl font-bold">{line}</p>
            <p className="mt-0.5 text-sm text-muted">{title}</p>
            <p className="mt-2 text-xs text-muted">Tap anywhere to close</p>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>,
    document.body,
  );
}
