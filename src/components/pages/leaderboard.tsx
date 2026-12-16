"use client";

import { motion } from "framer-motion";
import { Podium } from "@/components/admin/podium";
import { Avatar } from "@/components/admin/avatar";
import { computeTeam } from "@/components/admin/stats";
import { useAuth } from "@/lib/firebase/auth-context";
import { useMembers, useSponsors } from "@/lib/firebase/data";
import { formatScoreBreakdown } from "@/lib/scoring";
import { cn } from "@/lib/utils";

export function Leaderboard() {
  const { profile } = useAuth();
  const { sponsors, scored, loading } = useSponsors();
  const members = useMembers();
  const team = computeTeam(members, sponsors, scored);

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <header className="space-y-3">
        <div>
          <h1 className="font-display text-3xl font-bold">Leaderboard</h1>
          <p className="mt-1 text-muted">Points this month (from Wed 2 Dec, 10 PM): logged data, closed deals, and reasoned refusals.</p>
        </div>
        <div className="grid gap-2 rounded-2xl border border-line bg-raised p-4 text-xs text-muted sm:grid-cols-3">
          <div>
            <p className="font-semibold text-fg">Logging new data</p>
            <p className="mt-0.5">Fund 5 · Catering &amp; Materials 3 · Host 2 · Courses &amp; Technical 1. A company someone already logged: one point less (never below 1).</p>
          </div>
          <div>
            <p className="font-semibold text-mint">Closing a deal (extra)</p>
            <p className="mt-0.5">Fund +15 · Catering &amp; Materials +13 · Host +12 · Courses &amp; Technical +10</p>
          </div>
          <div>
            <p className="font-semibold text-coral">Refusal with reason</p>
            <p className="mt-0.5">+3 points for any category</p>
          </div>
        </div>
      </header>

      {loading ? (
        <div className="h-80 animate-pulse rounded-3xl bg-raised" />
      ) : (
        <>
          <Podium team={team} />
          <ol className="space-y-2">
            {team.map((row, i) => (
              <motion.li
                layout
                key={row.member.id}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3, delay: Math.min(i * 0.04, 0.4), ease: [0.16, 1, 0.3, 1] }}
                className={cn(
                  "flex items-center gap-4 rounded-2xl border border-line bg-raised px-4 py-3",
                  row.member.id === profile?.id && "border-sky/60 bg-sky/10",
                )}
              >
                <span className="w-6 text-center font-display font-bold text-muted">{i + 1}</span>
                <Avatar member={row.member} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {row.member.name}
                    {row.member.id === profile?.id && <span className="ml-2 text-xs text-sky">You</span>}
                  </p>
                  <p className="truncate text-sm text-muted">
                    {row.entries} logged · {row.won} won
                    {row.points > 0 ? ` · ${formatScoreBreakdown(row.score)}` : ""}
                  </p>
                </div>
                <span title={formatScoreBreakdown(row.score)} className="font-display text-2xl font-extrabold text-gold">
                  {row.points}
                </span>
              </motion.li>
            ))}
          </ol>
          {team.length === 0 && <p className="text-center text-muted">No one is on the board yet.</p>}
        </>
      )}
    </div>
  );
}
