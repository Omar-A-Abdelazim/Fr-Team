"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { STATUS_META, STATUSES } from "@/lib/constants";
import { formatScoreBreakdown } from "@/lib/scoring";
import type { SponsorStatus } from "@/types";
import { Avatar } from "./avatar";
import type { TeamRow } from "./stats";

/** Bar colours: "not contacted" is lifted so it reads on the dark card. */
const barColor = (s: SponsorStatus) => (s === "not_contacted" ? "color-mix(in srgb, var(--fg-muted) 55%, transparent)" : STATUS_META[s].color);

/** Where this member's sponsors are right now: one segment per status, sized by count. */
function StatusBar({ row, delay }: { row: TeamRow; delay: number }) {
  const parts = STATUSES.filter((s) => (row.byStatus[s] ?? 0) > 0);
  const total = parts.reduce((n, s) => n + (row.byStatus[s] ?? 0), 0);
  if (total === 0) return <span className="text-xs text-muted">No sponsors yet</span>;
  const label = parts.map((s) => `${row.byStatus[s]} ${STATUS_META[s].label.toLowerCase()}`).join(", ");
  return (
    <div role="img" aria-label={label} title={label} className="flex h-2 w-full gap-[3px]">
      {parts.map((s: SponsorStatus, k) => (
        <motion.span
          key={s}
          title={`${STATUS_META[s].label}: ${row.byStatus[s]}`}
          className="h-full origin-left rounded-full transition-[filter,transform] duration-200 hover:scale-y-150 hover:brightness-125"
          style={{ background: barColor(s), flexGrow: row.byStatus[s], flexBasis: 0, minWidth: 6 }}
          initial={{ scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{ delay: delay + k * 0.05, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        />
      ))}
    </div>
  );
}

/** The colours used in the bars, only for statuses somebody actually has. */
function Legend({ team }: { team: TeamRow[] }) {
  const used = STATUSES.filter((s) => team.some((r) => (r.byStatus[s] ?? 0) > 0));
  if (used.length === 0) return null;
  return (
    <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-2 border-t border-line pt-4 text-xs text-muted" aria-label="Status colours">
      {used.map((s) => (
        <li key={s} className="flex items-center gap-1.5">
          <span aria-hidden className="h-2 w-4 rounded-full" style={{ background: barColor(s) }} />
          {STATUS_META[s].label}
        </li>
      ))}
    </ul>
  );
}

const cols = [
  { key: "entries", label: "Entries" },
  { key: "contacted", label: "Contacted" },
  { key: "noReply", label: "No reply" },
  { key: "refused", label: "Refused" },
  { key: "won", label: "Won" },
  { key: "points", label: "Points" },
] as const;

export function TeamTable({ team, memberHref = (id) => `/admin/members/${id}` }: { team: TeamRow[]; memberHref?: (id: string) => string }) {
  return (
    <section className="rounded-3xl border border-line bg-raised p-6 sm:p-8">
      <h2 className="font-display text-xl font-bold">Team</h2>
      <p className="mt-1 text-sm text-muted">Ranked by points. The bar shows where each member&apos;s sponsors are right now.</p>

      <div className="mt-6 hidden sm:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-muted">
              <th className="pb-3 pl-4 font-medium">Member</th>
              {cols.map((c) => (
                <th key={c.key} className="pb-3 text-right font-medium">{c.label}</th>
              ))}
              <th className="w-48 pb-3 pl-6 pr-4 font-medium">Where they are</th>
            </tr>
          </thead>
          <tbody>
            {team.map((row, i) => (
              <motion.tr
                key={row.member.id}
                layout
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.1 + i * 0.06, duration: 0.45 }}
                className="border-t border-line"
              >
                <td className="py-3.5 pl-4">
                  <Link href={memberHref(row.member.id)} className="flex items-center gap-3 hover:text-sky">
                    <Avatar member={row.member} />
                    <span className="font-medium">{row.member.name}</span>
                  </Link>
                </td>
                {cols.map((c) => (
                  <td
                    key={c.key}
                    title={c.key === "points" ? formatScoreBreakdown(row.score) : undefined}
                    className={`py-3.5 text-right tabular-nums ${c.key === "points" ? "font-display text-base font-bold text-gold" : c.key === "won" ? "text-mint" : ""}`}
                  >
                    {row[c.key]}
                  </td>
                ))}
                <td className="py-3.5 pl-6 pr-4">
                  <StatusBar row={row} delay={0.3 + i * 0.06} />
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
        <Legend team={team} />
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:hidden">
        {team.map((row, i) => (
          <motion.div
            key={row.member.id}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06 }}
            className="rounded-2xl bg-bg/50 p-4"
          >
            <div className="flex items-center gap-3">
              <Avatar member={row.member} />
              <Link href={memberHref(row.member.id)} className="flex-1 font-medium hover:text-sky">
                {row.member.name}
              </Link>
              <span title={formatScoreBreakdown(row.score)} className="font-display text-xl font-bold text-gold">
                {row.points}
              </span>
            </div>
            <div className="mt-3"><StatusBar row={row} delay={0.2 + i * 0.06} /></div>
            <dl className="mt-3 grid grid-cols-5 gap-2 text-center text-xs">
              {cols.filter((c) => c.key !== "points").map((c) => (
                <div key={c.key}>
                  <dd className="font-display text-base font-bold">{row[c.key]}</dd>
                  <dt className="text-muted">{c.label}</dt>
                </div>
              ))}
            </dl>
          </motion.div>
        ))}
        <Legend team={team} />
      </div>
    </section>
  );
}
