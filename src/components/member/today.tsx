"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { REFUSAL_POINTS } from "@/lib/scoring";
import type { Sponsor } from "@/types";

const FOLLOW_UP_DAYS = 4;
const DAY = 86_400_000;
const WAITING = new Set(["contacted", "no_reply", "follow_up"]);

type Item = { id: string; tone: string; text: React.ReactNode; action: { label: string; href?: string; onClick?: () => void } };

/** What needs this member today: follow-ups due, companies not emailed yet, refusals missing a reason. */
export function Today({ mine, onAddReason }: { mine: Sponsor[]; onAddReason: (s: Sponsor) => void }) {
  const [now] = useState(() => Date.now());

  const items = useMemo(() => {
    const out: (Item & { rank: number })[] = [];
    for (const s of mine) {
      const days = Math.floor((now - (Date.parse(s.updatedAt) || now)) / DAY);
      if (WAITING.has(s.status) && days >= FOLLOW_UP_DAYS)
        out.push({
          id: s.id,
          rank: 0 + 1 / (days + 1),
          tone: "bg-gold",
          text: (
            <>
              <b className="font-semibold text-fg">{s.name}</b> hasn&apos;t replied in {days} days
            </>
          ),
          action: { label: "Send follow-up", href: `/app/emails?to=${encodeURIComponent(s.id)}` },
        });
      else if (s.status === "not_contacted")
        out.push({
          id: s.id,
          rank: 1,
          tone: "bg-sky",
          text: (
            <>
              <b className="font-semibold text-fg">{s.name}</b> {s.aiBriefAt ? "is researched and ready, no email yet" : "hasn't been emailed yet"}
            </>
          ),
          action: s.email ? { label: "Write email", href: `/app/emails?to=${encodeURIComponent(s.id)}` } : { label: "Add an email", href: "/app/sent" },
        });
      else if (s.status === "refused" && !s.refusal?.category)
        out.push({
          id: s.id,
          rank: 0.5,
          tone: "bg-coral",
          text: (
            <>
              <b className="font-semibold text-fg">{s.name}</b> said no, but there&apos;s no reason logged
            </>
          ),
          action: { label: `Add reason, +${REFUSAL_POINTS}`, onClick: () => onAddReason(s) },
        });
    }
    return out.sort((a, b) => a.rank - b.rank);
  }, [mine, now, onAddReason]);

  const shown = items.slice(0, 5);
  const btn = "fx-arrow inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-sky hover:bg-sky/10";

  return (
    <section aria-labelledby="today-h" className="overflow-hidden rounded-2xl border border-line bg-raised">
      <div className="flex items-baseline justify-between gap-3 border-b border-line px-5 py-3.5">
        <h2 id="today-h" className="font-display text-xl font-bold">Today</h2>
        <p className="text-sm text-muted">
          {items.length === 0 ? "Nothing waiting on you" : `${items.length} ${items.length === 1 ? "thing needs" : "things need"} you`}
        </p>
      </div>
      {shown.length === 0 ? (
        <p className="px-5 py-4 text-sm text-muted">All caught up. A new company is the fastest way to more points.</p>
      ) : (
        <ul>
          {shown.map((it) => (
            <li key={`${it.id}-${it.action.label}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-5 py-2.5 last:border-b-0 hover:bg-fg/[0.03]">
              <span aria-hidden className={`size-2 shrink-0 rounded-full ${it.tone}`} />
              <p className="min-w-0 flex-1 text-[15px] text-muted">{it.text}</p>
              {it.action.href ? (
                <Link href={it.action.href} className={btn}>
                  {it.action.label}
                  <ArrowRight aria-hidden className="size-4" />
                </Link>
              ) : (
                <button type="button" onClick={it.action.onClick} className={btn}>
                  {it.action.label}
                  <ArrowRight aria-hidden className="size-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {items.length > shown.length && <p className="border-t border-line px-5 py-2.5 text-xs text-muted">+{items.length - shown.length} more below in your sponsors</p>}
    </section>
  );
}
