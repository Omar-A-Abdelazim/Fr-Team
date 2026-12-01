"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { INACTIVE_DAYS, daysSince } from "@/lib/hr";
import { GROUP_LABEL, PARTNER_GROUPS, formatWeekRange } from "@/lib/scoring";
import { EmptyStats, MemberDot, ago, useFreshHrStats } from "./common";
import { HrNotes } from "./notes";

export function HrMemberPage() {
  const { uid: raw } = useParams<{ uid: string }>();
  const uid = decodeURIComponent(raw ?? "");
  const { stats, loading, now, busy } = useFreshHrStats();

  const m = stats?.members.find((x) => x.id === uid);
  const back = (
    <Link
      href="/hr"
      className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg"
    >
      <ArrowLeft className="size-4" aria-hidden />
      Team stats
    </Link>
  );

  if (!stats)
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        {back}
        <EmptyStats loading={loading || busy} />
      </div>
    );
  if (!m)
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        {back}
        <p className="rounded-3xl border border-line bg-raised p-6 text-sm text-muted">
          This person isn&apos;t an active FR member, so there are no stats for
          them.
        </p>
      </div>
    );

  const weekly = stats.weeks
    .map((w, i) => ({
      w,
      p: m.weekly[i] ?? { collect: 0, deal: 0, refusal: 0, total: 0 },
    }))
    .reverse();
  const maxWeek = Math.max(1, ...weekly.map((x) => x.p.total));
  const maxGroup = Math.max(
    1,
    ...PARTNER_GROUPS.map((g) => m.groups[g].logged),
  );
  const idle = daysSince(m.lastActive, now);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {back}
      <header className="flex flex-wrap items-center gap-4">
        <MemberDot
          name={m.name}
          color={m.color}
          photoURL={m.photoURL}
          size={56}
        />
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-bold">{m.name}</h1>
          <p className="text-sm text-muted">
            {m.position || "FR member"} · last active{" "}
            {ago(m.lastActive, now).toLowerCase()}
            {idle >= INACTIVE_DAYS && (
              <span className="ml-2 rounded-full bg-amber/20 px-2 py-0.5 text-xs font-semibold text-fg">
                Inactive
              </span>
            )}
          </p>
        </div>
      </header>

      <section
        aria-label="Totals"
        className="grid grid-cols-2 gap-3 md:grid-cols-4"
      >
        {[
          [
            "Points this month",
            m.points.total,
            `${m.points.collect} data · ${m.points.deal} deal · ${m.points.refusal} refusal`,
          ],
          ["This week", m.weekly[0]?.total ?? 0, "points since Saturday"],
          [
            "Companies logged",
            m.logged,
            `${m.contacted} contacted${m.waiting ? ` · ${m.waiting} waiting for review` : ""}`,
          ],
          [
            "Emails sent",
            m.emails.sent,
            `${m.emails.replied} replies · ${m.emails.accepted} accepted · ${m.emails.refused} refused`,
          ],
        ].map(([label, value, sub]) => (
          <div
            key={label as string}
            data-spot
            className="relative overflow-hidden rounded-2xl border border-line bg-raised p-4"
          >
            <p className="text-sm text-muted">{label}</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums">
              {value}
            </p>
            <p className="mt-1 text-xs text-muted">{sub}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section
          aria-labelledby="types-h"
          className="rounded-3xl border border-line bg-raised p-5"
        >
          <h2 id="types-h" className="font-display text-lg font-semibold">
            By type
          </h2>
          <ul className="mt-4 space-y-4">
            {PARTNER_GROUPS.map((g) => {
              const x = m.groups[g];
              return (
                <li key={g}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium">{GROUP_LABEL[g]}</span>
                    <span className="tabular-nums text-muted">
                      <span className="font-semibold text-fg">{x.logged}</span>{" "}
                      logged · {x.deals} deals · {x.refused} refused ·{" "}
                      {x.points} pts
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 rounded-full bg-fg/5">
                    <div
                      className="h-full rounded-full bg-sky"
                      style={{ width: `${(x.logged / maxGroup) * 100}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section
          aria-labelledby="weeks-h"
          className="rounded-3xl border border-line bg-raised p-5"
        >
          <h2 id="weeks-h" className="font-display text-lg font-semibold">
            Points per week
          </h2>
          <ul className="mt-4 space-y-1.5">
            {weekly.map(({ w, p }) => (
              <li
                key={w.start}
                className="grid grid-cols-[7.5rem_minmax(0,1fr)_2.5rem] items-center gap-2 text-xs"
              >
                <span className="whitespace-nowrap text-muted">
                  {formatWeekRange(Date.parse(w.start), Date.parse(w.end), now)}
                </span>
                <span className="h-3 rounded-full bg-fg/5">
                  <span
                    className="block h-full rounded-full bg-gold"
                    style={{ width: `${(p.total / maxWeek) * 100}%` }}
                  />
                </span>
                <span className="text-right font-semibold tabular-nums">
                  {p.total}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <HrNotes memberId={uid} memberName={m.name} />
    </div>
  );
}
