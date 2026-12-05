"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Award, Check, ChevronLeft, ChevronRight, Copy, Star } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Avatar } from "@/components/admin/avatar";
import { useMembers, useSponsors } from "@/lib/firebase/data";
import { BONUS_EVERY, MONTH_START, WEEK_TARGET, addEvent, formatWeekRange, isRanked, rateWeek, scoreEvents, weekRange, type ScoreParts } from "@/lib/scoring";
import type { Member } from "@/types";
import { cn } from "@/lib/utils";

const EASE = [0.16, 1, 0.3, 1] as const;

function AnimatedStars({ stars, delay = 0 }: { stars: number; delay?: number }) {
  const reduce = !!useReducedMotion();
  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden>
      {Array.from({ length: 5 }, (_, i) => {
        const fill = Math.max(0, Math.min(1, stars - i));
        return (
          <span key={i} className="relative inline-block size-4">
            <Star className="size-4 text-line" />
            {fill > 0 && (
              <motion.span
                className="absolute inset-y-0 left-0 overflow-hidden"
                initial={reduce ? { width: `${fill * 100}%` } : { width: 0 }}
                animate={{ width: `${fill * 100}%` }}
                transition={{ duration: reduce ? 0 : 0.45, delay: reduce ? 0 : delay + i * 0.05, ease: EASE }}
              >
                <Star className="size-4 fill-gold text-gold" />
              </motion.span>
            )}
          </span>
        );
      })}
    </span>
  );
}

function fmtStars(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export function RatingsPage() {
  const { scored: sponsors, loading } = useSponsors();
  const members = useMembers();
  const reduce = !!useReducedMotion();
  const [now] = useState(() => Date.now());
  const [mode, setMode] = useState<"week" | "all">("week");
  const [offset, setOffset] = useState(0);
  const [copied, setCopied] = useState(false);

  const [startMs, endMs] = useMemo(() => weekRange(offset, now), [offset, now]);
  const rangeLabel = useMemo(() => formatWeekRange(startMs, endMs, now), [startMs, endMs, now]);

  const rankedMembers = useMemo(
    () => members.filter(isRanked).sort((a, b) => a.name.localeCompare(b.name)),
    [members],
  );

  const rows = useMemo(() => {
    const byId = new Map<string, Member>(rankedMembers.map((m) => [m.id, m]));
    const byMember = new Map<string, ScoreParts>(
      rankedMembers.map((m) => [m.id, { collect: 0, deal: 0, refusal: 0, total: 0 }]),
    );

    for (const s of sponsors) {
      if (!byId.has(s.ownerId)) continue;
      const cur = byMember.get(s.ownerId)!;
      for (const ev of scoreEvents(s)) {
        if (mode === "all" || (ev.at >= startMs && ev.at < endMs)) addEvent(cur, ev);
      }
    }

    // the month is rated against the goal for every week started so far
    const weeksSoFar = Math.max(1, Math.ceil((now - MONTH_START) / (7 * 864e5)));
    const rated = rateWeek(byMember, mode === "all" ? WEEK_TARGET * weeksSoFar : WEEK_TARGET);
    return rated.map((r) => ({ ...r, member: byId.get(r.memberId)! }));
  }, [rankedMembers, sponsors, mode, startMs, endMs, now]);

  async function copyAsText() {
    if (rows.length === 0) return;
    const heading = mode === "all" ? "FR Hub Ratings — This month" : `FR Hub Weekly Ratings (${rangeLabel})`;
    const lines = rows.map((r, i) => {
      const bonus = r.bonus ? ` (+${r.bonus} bonus)` : "";
      return `${i + 1}. ${r.member.name} — ${r.points.companies ?? 0} companies, ${r.points.total} pts (${r.points.collect} data, ${r.points.deal} deal, ${r.points.refusal} refusal) — ${fmtStars(r.stars)} / 5${bonus}`;
    });
    try {
      await navigator.clipboard.writeText([heading, "", ...lines].join("\n"));
      setCopied(true);
      toast.success("Copied ratings to clipboard");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Couldn't copy to clipboard");
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold">Ratings</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Everyone is rated against the same goal: {WEEK_TARGET} companies a week is 5 stars, fewer counts in proportion. Every {BONUS_EVERY} companies past the goal adds a +1 bonus. A company someone already logged still counts as a company, with one point less.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void copyAsText()}
          disabled={loading || rows.length === 0}
          className="inline-flex h-10 shrink-0 items-center gap-2 self-start rounded-full border border-line bg-raised px-4 text-sm font-semibold transition-colors hover:bg-fg/5 disabled:opacity-40 sm:self-auto"
        >
          {copied ? <Check className="size-4 text-mint" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          {copied ? "Copied" : "Copy as text"}
        </button>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-raised p-3 sm:px-4">
        {mode === "week" ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOffset(0)}
              className={cn(
                "h-9 rounded-full px-3.5 text-sm font-medium transition-colors",
                offset === 0 ? "bg-sky text-[#071a33]" : "text-muted hover:text-fg",
              )}
            >
              This week
            </button>
            <button
              type="button"
              onClick={() => setOffset(1)}
              className={cn(
                "h-9 rounded-full px-3.5 text-sm font-medium transition-colors",
                offset === 1 ? "bg-sky text-[#071a33]" : "text-muted hover:text-fg",
              )}
            >
              Last week
            </button>
            <div className="flex items-center gap-1 pl-1">
              <button
                type="button"
                onClick={() => setOffset((o) => o + 1)}
                aria-label="Previous week"
                className="grid size-9 place-items-center rounded-full border border-line text-muted hover:bg-fg/5 hover:text-fg"
              >
                <ChevronLeft className="size-4" aria-hidden />
              </button>
              <span className="min-w-[8.5rem] px-2 text-center text-sm font-semibold">{rangeLabel}</span>
              <button
                type="button"
                disabled={offset === 0}
                onClick={() => setOffset((o) => Math.max(0, o - 1))}
                aria-label="Next week"
                className="grid size-9 place-items-center rounded-full border border-line text-muted hover:bg-fg/5 hover:text-fg disabled:cursor-not-allowed disabled:opacity-35"
              >
                <ChevronRight className="size-4" aria-hidden />
              </button>
            </div>
          </div>
        ) : (
          <p className="px-2 text-sm font-semibold">This month so far</p>
        )}

        <button
          type="button"
          aria-pressed={mode === "all"}
          onClick={() => setMode((m) => (m === "week" ? "all" : "week"))}
          className={cn(
            "h-9 rounded-full border px-4 text-sm font-semibold transition-colors",
            mode === "all" ? "border-transparent bg-gold text-[#071a33]" : "border-line text-muted hover:text-fg",
          )}
        >
          This month
        </button>
      </div>

      {loading ? (
        <div className="h-80 animate-pulse rounded-3xl bg-raised" />
      ) : rows.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line p-10 text-center text-muted">
          No ranked members yet.
        </div>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-3xl border border-line bg-raised md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs font-semibold text-muted">
                  <th className="px-5 py-3.5">#</th>
                  <th className="px-4 py-3.5">Member</th>
                  <th className="px-4 py-3.5 text-right">Data pts</th>
                  <th className="px-4 py-3.5 text-right">Deal pts</th>
                  <th className="px-4 py-3.5 text-right">Refusal pts</th>
                  <th className="px-4 py-3.5 text-right">Total</th>
                  <th className="px-5 py-3.5">Rating</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <motion.tr
                    key={r.member.id}
                    initial={reduce ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, delay: Math.min(i * 0.04, 0.35), ease: EASE }}
                    className="border-t border-line"
                  >
                    <td className="px-5 py-3.5 font-display font-bold text-muted">{i + 1}</td>
                    <td className="px-4 py-3.5">
                      <Link href={`/admin/members/${r.member.id}`} className="flex items-center gap-3 hover:text-sky">
                        <Avatar member={r.member} size={36} />
                        <span className="font-medium">{r.member.name}</span>
                      </Link>
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-muted">{r.points.collect}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-mint">{r.points.deal}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-coral">{r.points.refusal}</td>
                    <td className="px-4 py-3.5 text-right font-display text-base font-bold tabular-nums text-gold">
                      {r.points.total}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <AnimatedStars key={`${mode}-${offset}-${r.member.id}-${r.stars}`} stars={r.stars} delay={Math.min(i * 0.04, 0.3)} />
                        <span className="font-semibold tabular-nums">{fmtStars(r.stars)} / 5</span>
                        {r.bonus > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-gold px-2.5 py-0.5 text-xs font-bold text-[#071a33]">
                            <Award className="size-3" aria-hidden />
                            +{r.bonus} bonus
                          </span>
                        )}
                      </div>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {rows.map((r, i) => (
              <li key={r.member.id} className="rounded-2xl border border-line bg-raised p-4">
                <div className="flex items-center gap-3">
                  <span className="w-5 font-display font-bold text-muted">{i + 1}</span>
                  <Avatar member={r.member} size={36} />
                  <Link href={`/admin/members/${r.member.id}`} className="min-w-0 flex-1 truncate font-semibold hover:text-sky">
                    {r.member.name}
                  </Link>
                  <span className="font-display text-xl font-extrabold text-gold">{r.points.total}</span>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AnimatedStars key={`${mode}-${offset}-${r.member.id}-${r.stars}`} stars={r.stars} />
                    <span className="text-sm font-semibold tabular-nums">{fmtStars(r.stars)} / 5</span>
                  </div>
                  {r.bonus > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-gold px-2.5 py-0.5 text-xs font-bold text-[#071a33]">
                      <Award className="size-3" aria-hidden />
                      +{r.bonus} bonus
                    </span>
                  )}
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-bg/60 px-3 py-2 text-center text-xs">
                  <div>
                    <dt className="text-muted">Data</dt>
                    <dd className="font-semibold">{r.points.collect}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Deal</dt>
                    <dd className="font-semibold text-mint">{r.points.deal}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Refusal</dt>
                    <dd className="font-semibold text-coral">{r.points.refusal}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
