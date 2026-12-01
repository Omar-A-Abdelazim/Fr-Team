"use client";

import { AlertTriangle, Download } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { GROUP_LABEL, PARTNER_GROUPS } from "@/lib/scoring";
import { INACTIVE_DAYS, daysSince, type HrMemberStats } from "@/lib/hr";
import { EmptyStats, MemberDot, RefreshButton, ago, useFreshHrStats } from "./common";

type SortKey = "total" | "week" | "logged" | "deals" | "name";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "total", label: "Total points" },
  { key: "week", label: "This week" },
  { key: "logged", label: "Companies logged" },
  { key: "deals", label: "Deals" },
  { key: "name", label: "Name" },
];

const deals = (m: HrMemberStats) => PARTNER_GROUPS.reduce((n, g) => n + m.groups[g].deals, 0);
const refused = (m: HrMemberStats) => PARTNER_GROUPS.reduce((n, g) => n + m.groups[g].refused, 0);

function csvCell(v: string | number) {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function HrTeamPage() {
  const { stats, loading, now, busy, refresh } = useFreshHrStats();
  const [sort, setSort] = useState<SortKey>("total");

  const rows = useMemo(() => {
    const list = [...(stats?.members ?? [])];
    const val = (m: HrMemberStats) =>
      sort === "total" ? m.points.total : sort === "week" ? (m.weekly[0]?.total ?? 0) : sort === "logged" ? m.logged : deals(m);
    return sort === "name" ? list.sort((a, b) => a.name.localeCompare(b.name)) : list.sort((a, b) => val(b) - val(a) || a.name.localeCompare(b.name));
  }, [stats, sort]);

  const inactive = useMemo(
    () => rows.filter((m) => daysSince(m.lastActive, now) >= INACTIVE_DAYS).sort((a, b) => daysSince(b.lastActive, now) - daysSince(a.lastActive, now)),
    [rows, now],
  );

  const team = useMemo(() => {
    const t = { points: 0, week: 0, logged: 0, deals: 0, sent: 0, groups: Object.fromEntries(PARTNER_GROUPS.map((g) => [g, { logged: 0, deals: 0 }])) };
    for (const m of rows) {
      t.points += m.points.total;
      t.week += m.weekly[0]?.total ?? 0;
      t.logged += m.logged;
      t.deals += deals(m);
      t.sent += m.emails.sent;
      for (const g of PARTNER_GROUPS) {
        t.groups[g].logged += m.groups[g].logged;
        t.groups[g].deals += m.groups[g].deals;
      }
    }
    return t;
  }, [rows]);

  function exportCsv() {
    const head = [
      "Member", "Total points", "Data points", "Deal points", "Refusal points", "This week",
      ...PARTNER_GROUPS.flatMap((g) => [`${GROUP_LABEL[g]} logged`, `${GROUP_LABEL[g]} deals`]),
      "Companies logged", "Contacted", "Emails sent", "Replies", "Deals", "Refusals", "Last active",
    ];
    const lines = rows.map((m) => [
      m.name, m.points.total, m.points.collect, m.points.deal, m.points.refusal, m.weekly[0]?.total ?? 0,
      ...PARTNER_GROUPS.flatMap((g) => [m.groups[g].logged, m.groups[g].deals]),
      m.logged, m.contacted, m.emails.sent, m.emails.replied, deals(m), refused(m), m.lastActive ? m.lastActive.slice(0, 10) : "",
    ]);
    const csv = "﻿" + [head, ...lines].map((r) => r.map(csvCell).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `fr-team-stats-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold">Team stats</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Points and counts for every FR member since the month started (Wed 2 Dec, 10 PM). Company names and contact details stay with the FR team.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RefreshButton busy={busy} onClick={() => void refresh()} updatedAt={stats?.updatedAt} now={now} />
          <button
            type="button"
            onClick={exportCsv}
            disabled={!rows.length}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-sky px-4 text-sm font-semibold text-[#071a33] disabled:opacity-40"
          >
            <Download className="size-4" aria-hidden />
            Export CSV
          </button>
        </div>
      </header>

      {!stats ? (
        <EmptyStats loading={loading || busy} />
      ) : (
        <>
          <section aria-label="Team totals" className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {[
              ["Members", rows.length],
              ["Points this month", team.points],
              ["Points this week", team.week],
              ["Logged this month", team.logged],
              ["Deals closed", team.deals],
            ].map(([label, value]) => (
              <div key={label} data-spot className="relative overflow-hidden rounded-2xl border border-line bg-raised p-4">
                <p className="text-sm text-muted">{label}</p>
                <p className="mt-1 font-display text-2xl font-bold tabular-nums">{value}</p>
              </div>
            ))}
          </section>

          <section aria-label="Companies by type" className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {PARTNER_GROUPS.map((g) => (
              <div key={g} data-spot className="relative overflow-hidden rounded-2xl border border-line bg-raised p-4">
                <p className="text-sm font-semibold">{GROUP_LABEL[g]}</p>
                <p className="mt-1 text-sm text-muted">
                  <span className="font-display text-xl font-bold text-fg tabular-nums">{team.groups[g].logged}</span> logged
                  <span className="mx-1.5">·</span>
                  <span className="font-semibold text-fg tabular-nums">{team.groups[g].deals}</span> deals
                </p>
              </div>
            ))}
          </section>

          {inactive.length > 0 && (
            <section aria-labelledby="inactive-h" className="rounded-3xl border border-amber/50 bg-amber/10 p-5">
              <h2 id="inactive-h" className="flex items-center gap-2 font-display text-lg font-semibold">
                <AlertTriangle className="size-5 text-amber" aria-hidden />
                No activity for {INACTIVE_DAYS}+ days
              </h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {inactive.map((m) => (
                  <li key={m.id}>
                    <Link href={`/hr/members/${m.id}`} className="inline-flex items-center gap-2 rounded-full border border-line bg-raised py-1 pl-1 pr-3 text-sm hover:bg-fg/5">
                      <MemberDot name={m.name} color={m.color} photoURL={m.photoURL} size={26} />
                      <span className="font-medium">{m.name}</span>
                      <span className="text-muted">{m.lastActive ? `${daysSince(m.lastActive, now)} days` : "never active"}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="members-h" className="rounded-3xl border border-line bg-raised">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
              <h2 id="members-h" className="font-display text-lg font-semibold">Members</h2>
              <label className="flex items-center gap-2 text-sm text-muted">
                Sort by
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as SortKey)}
                  className="h-10 rounded-xl border border-line bg-raised px-3 text-sm text-fg"
                >
                  {SORTS.map((s) => (
                    <option key={s.key} value={s.key}>{s.label}</option>
                  ))}
                </select>
              </label>
            </div>
            {rows.length === 0 ? (
              <p className="p-6 text-sm text-muted">No approved FR members yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] text-sm">
                  <thead className="text-left text-xs text-muted">
                    <tr className="border-b border-line">
                      <th className="px-5 py-3 font-medium">Member</th>
                      <th className="px-3 py-3 text-right font-medium">Points</th>
                      <th className="px-3 py-3 text-right font-medium">This week</th>
                      {PARTNER_GROUPS.map((g) => (
                        <th key={g} className="px-3 py-3 text-right font-medium" title="Logged / deals">{GROUP_LABEL[g]}</th>
                      ))}
                      <th className="px-3 py-3 text-right font-medium">Emails</th>
                      <th className="px-3 py-3 text-right font-medium">Replies</th>
                      <th className="px-3 py-3 text-right font-medium">Deals</th>
                      <th className="px-3 py-3 text-right font-medium">Refusals</th>
                      <th className="px-5 py-3 font-medium">Last active</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((m) => {
                      const idle = daysSince(m.lastActive, now) >= INACTIVE_DAYS;
                      return (
                        <tr key={m.id} className="border-b border-line last:border-b-0 hover:bg-fg/[0.03]">
                          <td className="px-5 py-3">
                            <Link href={`/hr/members/${m.id}`} className="flex items-center gap-2.5 font-medium hover:underline">
                              <MemberDot name={m.name} color={m.color} photoURL={m.photoURL} size={30} />
                              <span className="truncate">{m.name}</span>
                            </Link>
                          </td>
                          <td className="px-3 py-3 text-right font-display text-base font-bold tabular-nums">{m.points.total}</td>
                          <td className="px-3 py-3 text-right tabular-nums">{m.weekly[0]?.total ?? 0}</td>
                          {PARTNER_GROUPS.map((g) => (
                            <td key={g} className="px-3 py-3 text-right tabular-nums">
                              {m.groups[g].logged}
                              <span className="text-muted"> / {m.groups[g].deals}</span>
                            </td>
                          ))}
                          <td className="px-3 py-3 text-right tabular-nums">{m.emails.sent}</td>
                          <td className="px-3 py-3 text-right tabular-nums">{m.emails.replied}</td>
                          <td className="px-3 py-3 text-right tabular-nums text-mint">{deals(m)}</td>
                          <td className="px-3 py-3 text-right tabular-nums">{refused(m)}</td>
                          <td className={`whitespace-nowrap px-5 py-3 ${idle ? "text-amber" : "text-muted"}`}>{ago(m.lastActive, now)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <p className="border-t border-line px-5 py-3 text-xs text-muted">Type columns show companies logged / deals closed.</p>
          </section>
        </>
      )}
    </div>
  );
}
