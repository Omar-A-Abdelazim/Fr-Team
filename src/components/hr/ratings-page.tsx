"use client";

import { Award, Check, Copy, Star } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { formatWeekRange, rateWeek, type ScoreParts } from "@/lib/scoring";
import { cn } from "@/lib/utils";
import { EmptyStats, MemberDot, RefreshButton, useFreshHrStats } from "./common";

function Stars({ stars }: { stars: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden>
      {Array.from({ length: 5 }, (_, i) => {
        const fill = Math.max(0, Math.min(1, stars - i));
        return (
          <span key={i} className="relative inline-block size-4">
            <Star className="size-4 text-line" />
            <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
              <Star className="size-4 fill-gold text-gold" />
            </span>
          </span>
        );
      })}
    </span>
  );
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export function HrRatingsPage() {
  const { stats, loading, now, busy, refresh } = useFreshHrStats();
  const [week, setWeek] = useState(0);
  const [copied, setCopied] = useState(false);

  const weeks = stats?.weeks ?? [];
  const label = weeks[week] ? formatWeekRange(Date.parse(weeks[week].start), Date.parse(weeks[week].end), now) : "";

  const rows = useMemo(() => {
    const members = stats?.members ?? [];
    const byId = new Map(members.map((m) => [m.id, m]));
    const map = new Map<string, ScoreParts>(members.map((m) => [m.id, m.weekly[week] ?? { collect: 0, deal: 0, refusal: 0, total: 0 }]));
    return rateWeek(map).map((r) => ({ ...r, member: byId.get(r.memberId)! }));
  }, [stats, week]);

  async function copy() {
    const lines = rows.map(
      (r, i) => `${i + 1}. ${r.member.name}: ${r.points.total} pts, ${fmt(r.stars)} / 5${r.bonus ? ` (+${r.bonus} bonus)` : ""}`,
    );
    try {
      await navigator.clipboard.writeText([`FR weekly ratings (${label})`, "", ...lines].join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Couldn't copy to clipboard");
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold">Weekly ratings</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Weeks run Saturday to Friday. The top scorer gets 5, everyone else is rated against them, and the top scorer gets +1 when 25% or more ahead of #2.
          </p>
        </div>
        <RefreshButton busy={busy} onClick={() => void refresh()} updatedAt={stats?.updatedAt} now={now} />
      </header>

      {!stats ? (
        <EmptyStats loading={loading || busy} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-raised p-3 sm:px-4">
            <label className="flex items-center gap-2 text-sm text-muted">
              Week
              <select
                value={week}
                onChange={(e) => setWeek(Number(e.target.value))}
                className="h-10 rounded-xl border border-line bg-raised px-3 text-sm text-fg"
              >
                {weeks.map((w, i) => (
                  <option key={w.start} value={i}>
                    {i === 0 ? "This week" : i === 1 ? "Last week" : formatWeekRange(Date.parse(w.start), Date.parse(w.end), now)}
                  </option>
                ))}
              </select>
            </label>
            <span className="text-sm font-medium">{label}</span>
            <button
              type="button"
              onClick={() => void copy()}
              disabled={!rows.length}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-sm font-semibold hover:bg-fg/5 disabled:opacity-40"
            >
              {copied ? <Check className="size-4 text-mint" aria-hidden /> : <Copy className="size-4" aria-hidden />}
              {copied ? "Copied" : "Copy as text"}
            </button>
          </div>

          <ol className="rounded-3xl border border-line bg-raised">
            {rows.map((r, i) => (
              <li key={r.memberId} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-4 last:border-b-0">
                <span className={cn("w-6 font-display text-lg font-bold tabular-nums", i === 0 && r.points.total > 0 ? "text-gold" : "text-muted")}>{i + 1}</span>
                <Link href={`/hr/members/${r.memberId}`} className="flex min-w-0 flex-1 items-center gap-3 hover:underline">
                  <MemberDot name={r.member.name} color={r.member.color} photoURL={r.member.photoURL} size={34} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{r.member.name}</span>
                    <span className="block text-xs text-muted">
                      {r.points.companies ?? 0} companies · {r.points.collect} data · {r.points.deal} deal · {r.points.refusal} refusal
                    </span>
                  </span>
                </Link>
                <span className="font-display text-lg font-bold tabular-nums">{r.points.total} pts</span>
                <span className="flex items-center gap-2" aria-label={`${fmt(r.stars)} out of 5`}>
                  <Stars stars={r.stars} />
                  <span className="w-8 text-sm font-semibold tabular-nums">{fmt(r.stars)}</span>
                  {r.bonus > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-gold/20 px-2 py-0.5 text-xs font-semibold">
                      <Award className="size-3.5" aria-hidden />+{r.bonus}
                    </span>
                  )}
                </span>
              </li>
            ))}
            {rows.length === 0 && <li className="p-6 text-sm text-muted">No approved FR members yet.</li>}
          </ol>
        </>
      )}
    </div>
  );
}
