"use client";

import { motion } from "framer-motion";
import { Crown, Trophy } from "lucide-react";
import { formatScoreBreakdown } from "@/lib/scoring";
import { Avatar } from "./avatar";
import type { TeamRow } from "./stats";

const SLOTS = [
  { rank: 2, h: 110, delay: 0.25, tone: "border-t-2 border-sky/70 bg-gradient-to-b from-sky/35 to-sky/[0.03]" },
  { rank: 1, h: 160, delay: 0.1, tone: "border-t-2 border-gold bg-gradient-to-b from-gold/40 to-gold/[0.04]" },
  { rank: 3, h: 80, delay: 0.4, tone: "border-t-2 border-amber/70 bg-gradient-to-b from-amber/35 to-amber/[0.03]" },
];

export function Podium({ team }: { team: TeamRow[] }) {
  const top = team.slice(0, 3);
  return (
    <section className="flex flex-col rounded-3xl border border-line bg-raised p-6 sm:p-8">
      <h2 className="flex items-center gap-2 font-display text-xl font-bold">
        <Trophy className="size-5 text-gold" /> Leaderboard
      </h2>
      <div className="mx-auto mt-6 grid w-full max-w-md flex-1 grid-cols-3 items-end gap-2 pt-10 sm:gap-3">
        {SLOTS.map((slot) => {
          const row = top[slot.rank - 1];
          if (!row) return <div key={slot.rank} className="min-w-0" aria-hidden />;
          const first = slot.rank === 1;
          return (
            <motion.div
              key={slot.rank}
              className="group flex min-w-0 cursor-default flex-col items-center"
              whileHover={{ y: -8 }}
              transition={{ type: "spring", stiffness: 380, damping: 18 }}
            >
              <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: slot.delay + 0.7, type: "spring", stiffness: 260, damping: 16 }}
                className="mb-2 flex w-full min-w-0 flex-col items-center gap-1"
              >
                {first && (
                  <motion.span animate={{ rotate: [-6, 6, -6], y: [0, -3, 0] }} transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}>
                    <Crown className="size-6 text-gold" />
                  </motion.span>
                )}
                <Avatar member={row.member} size={first ? 52 : 42} />
                <span className="block w-full truncate px-1 text-center text-xs font-medium sm:text-sm" title={row.member.name}>
                  {row.member.name.split(" ")[0]}
                </span>
              </motion.div>
              <motion.div
                initial={{ scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ delay: slot.delay, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
                className={`flex w-full origin-bottom items-start justify-center rounded-t-2xl pt-3 transition-[filter] duration-300 group-hover:brightness-125 ${slot.tone}`}
                style={{
                  height: `clamp(${Math.round(slot.h * 0.65)}px, ${(slot.h / 10).toFixed(1)}vw, ${slot.h}px)`,
                  ...(first ? { boxShadow: "0 -12px 40px -8px color-mix(in srgb, var(--gold) 45%, transparent)" } : {}),
                }}
              >
                <div className="text-center" title={formatScoreBreakdown(row.score)}>
                  <div className={`font-display font-bold ${first ? "text-2xl text-gold sm:text-3xl" : "text-xl sm:text-2xl"}`}>{row.points}</div>
                  <div className="text-xs text-muted">points</div>
                </div>
              </motion.div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
