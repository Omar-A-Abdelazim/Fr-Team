"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useMemo, useState } from "react";
import { CountUp } from "@/components/motion/count-up";
import { DEAL_POINTS, addEvent, isRanked, rateWeek, scoreEvents, sumScores, weekRange, type ScoreParts } from "@/lib/scoring";
import type { Member, Sponsor } from "@/types";

const EASE = [0.16, 1, 0.3, 1] as const;

function toMs(v: unknown) {
  return typeof v === "string" ? Date.parse(v) || 0 : 0;
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** The member's match-night scoreboard: rank, gap to the leader, month points and this week's rating. */
export function Scoreboard({ me, members, sponsors }: { me: Member; members: Member[]; sponsors: Sponsor[] }) {
  const reduce = !!useReducedMotion();
  const [now] = useState(() => Date.now());

  const s = useMemo(() => {
    const ranked = members.filter(isRanked);
    const totals = ranked
      .map((m) => ({ m, p: sumScores(sponsors.filter((x) => x.ownerId === m.id)).total }))
      .sort((a, b) => b.p - a.p || a.m.name.localeCompare(b.m.name));
    const mine = sumScores(sponsors.filter((x) => x.ownerId === me.id));
    const idx = totals.findIndex((t) => t.m.id === me.id);
    const leader = totals[0];

    const [a, b] = weekRange(0, now);
    const week = new Map<string, ScoreParts>(ranked.map((m) => [m.id, { collect: 0, deal: 0, refusal: 0, total: 0 }]));
    for (const sp of sponsors) {
      const cur = week.get(sp.ownerId);
      if (!cur) continue;
      for (const ev of scoreEvents(sp)) {
        if (ev.at >= a && ev.at < b) addEvent(cur, ev);
      }
    }
    const rating = rateWeek(week).find((r) => r.memberId === me.id);

    let line = "Log your first company to get on the board.";
    if (idx < 0) line = "Admins aren't ranked. Here's what you've earned this month.";
    else if (idx === 0 && mine.total > 0) {
      const gap = mine.total - (totals[1]?.p ?? 0);
      line = gap > 0 ? `You lead by ${gap} ${gap === 1 ? "point" : "points"}. Keep it that way.` : "You're tied for first. One more and it's yours.";
    } else if (leader && idx > 0) {
      const gap = leader.p - mine.total;
      line = gap <= DEAL_POINTS.Fund ? `${gap} behind ${leader.m.name.split(" ")[0]}. One Fund deal puts you first.` : `${gap} behind ${leader.m.name.split(" ")[0]}. Every logged company counts.`;
    }
    const progress = leader && leader.p > 0 ? Math.min(1, mine.total / leader.p) : 0;
    return { rank: idx >= 0 ? idx + 1 : null, mine, rating, line, progress };
  }, [members, sponsors, me.id, now]);

  return (
    <section
      aria-label="Your score"
      data-tilt="soft"
      className="relative overflow-hidden rounded-[24px] bg-field p-6 text-white shadow-[0_24px_60px_-30px_rgb(0_98_155/0.8)] sm:p-8"
    >
      {/* stadium light sweeping across the field */}
      {!reduce && (
        <motion.div
          aria-hidden
          className="pointer-events-none absolute -inset-y-10 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/10 to-transparent"
          initial={{ x: "-120%" }}
          animate={{ x: "420%" }}
          transition={{ duration: 3.2, ease: "easeInOut", repeat: Infinity, repeatDelay: 6 }}
        />
      )}
      <div className="relative grid grid-cols-2 items-end gap-x-6 gap-y-5 md:grid-cols-4">
        <div className="col-span-2">
          <p className="text-sm text-white/80">Hi {me.name.split(" ")[0]} · {s.rank ? "this month you are" : "admins play on the bench"}</p>
          <motion.p
            initial={reduce ? false : { opacity: 0, y: 14, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.3, ease: EASE }}
            className={s.rank ? "fx-shimmer inline-block font-display text-[clamp(72px,14vw,112px)] font-extrabold leading-[0.85]" : "fx-shimmer inline-block font-display text-[clamp(44px,8vw,64px)] font-extrabold leading-none"}
          >
            {s.rank ? `#${s.rank}` : "Not ranked"}
          </motion.p>
          <p className="mt-3 max-w-md text-[15px] text-white/90">{s.line}</p>
        </div>
        <div>
          <p className="text-[13px] text-white/80">Points this month</p>
          <CountUp to={s.mine.total} className="block font-display text-[56px] font-bold leading-none sm:text-[64px]" />
        </div>
        <div>
          <p className="text-[13px] text-white/80">Rating this week</p>
          <p className="font-display text-[56px] font-bold leading-none sm:text-[64px]">
            {s.rating ? fmt(s.rating.stars) : "0"}
            <span className="text-[26px] text-white/70">/5</span>
            {!!s.rating?.bonus && <span className="ml-2 align-middle text-base text-gold">+{s.rating.bonus}</span>}
          </p>
        </div>
        <div className="col-span-2 h-2.5 overflow-hidden rounded-full bg-white/20 md:col-span-4" role="presentation">
          <motion.div
            className="h-full origin-left rounded-full bg-gold"
            initial={{ scaleX: reduce ? s.progress : 0 }}
            animate={{ scaleX: s.progress }}
            transition={{ duration: 0.3, ease: EASE, delay: 0.1 }}
          />
        </div>
      </div>
    </section>
  );
}

type Win = { id: string; at: number; kind: "deal" | "new" | "no"; text: string; pts: number };

/** A slow ticker of what the team just did: deals, new companies, reasoned refusals. */
export function WinsTicker({ sponsors, members }: { sponsors: Sponsor[]; members: Member[] }) {
  const wins = useMemo(() => {
    const ranked = new Set(members.filter(isRanked).map((m) => m.id));
    const out: Win[] = [];
    for (const s of sponsors) {
      if (!ranked.has(s.ownerId)) continue;
      const who = (s.ownerName || "Someone").split(" ")[0];
      for (const ev of scoreEvents(s)) {
        if (ev.kind === "deal") out.push({ id: `${s.id}-d`, at: ev.at, kind: "deal", text: `${who} closed ${s.name}`, pts: ev.points });
        else if (ev.kind === "collect") out.push({ id: `${s.id}-c`, at: toMs(s.createdAt) || ev.at, kind: "new", text: typeof s.adjustment === "number" ? `${who}: points corrected` : s.penalty ? `${who} logged a company twice` : s.sharedFrom ? `${who} also found ${s.name}` : `${who} logged ${s.name}`, pts: ev.points });
        else out.push({ id: `${s.id}-r`, at: ev.at, kind: "no", text: `${who} logged why ${s.name} said no`, pts: ev.points });
      }
    }
    return out.sort((a, b) => b.at - a.at).slice(0, 10);
  }, [sponsors, members]);

  if (wins.length === 0) return null;
  const TAG = { deal: ["Deal", "text-mint"], new: ["New", "text-gold"], no: ["Reason", "text-coral"] } as const;
  const items = (dup: boolean) =>
    wins.map((w) => (
      <li key={`${w.id}${dup ? "-2" : ""}`} aria-hidden={dup || undefined} className="flex shrink-0 items-center gap-2 transition-[color,translate] duration-300 hover:-translate-y-0.5 hover:text-fg">
        <span className={`font-display text-sm font-bold ${TAG[w.kind][1]}`}>{TAG[w.kind][0]}</span>
        <span>{w.text}</span>
        <span className="font-semibold text-fg">+{w.pts}</span>
      </li>
    ));

  return (
    <div className="relative overflow-hidden border-y border-line py-2.5 text-sm text-muted [mask-image:linear-gradient(90deg,transparent,black_6%,black_94%,transparent)]">
      <p className="sr-only">Latest team activity</p>
      <ul className="ticker flex w-max gap-10 pr-10">
        {items(false)}
        {items(true)}
      </ul>
    </div>
  );
}
