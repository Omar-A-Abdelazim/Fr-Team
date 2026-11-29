"use client";

import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/lib/firebase/auth-context";
import { requestAnalysis } from "@/lib/firebase/data";
import type { Brief } from "@/lib/server/analyze";
import type { Sponsor } from "@/types";
import { cn } from "@/lib/utils";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky";

function parse(raw?: string): Brief | null {
  if (!raw) return null;
  try {
    const b = JSON.parse(raw);
    return b && typeof b === "object" ? (b as Brief) : null;
  } catch {
    return null;
  }
}

function toDate(v: unknown): Date | null {
  if (!v) return null;
  if (v instanceof Date) return v;
  if (typeof v === "string" || typeof v === "number") {
    const d = new Date(v);
    return isNaN(+d) ? null : d;
  }
  const o = v as { toDate?: () => Date; seconds?: number };
  if (typeof o.toDate === "function") return o.toDate();
  if (typeof o.seconds === "number") return new Date(o.seconds * 1000);
  return null;
}

function ago(d: Date) {
  const s = Math.max(0, (Date.now() - +d) / 1000);
  const units: [number, string][] = [[86400, "day"], [3600, "hour"], [60, "minute"]];
  for (const [n, name] of units) {
    if (s >= n) {
      const c = Math.floor(s / n);
      return `${c} ${name}${c === 1 ? "" : "s"} ago`;
    }
  }
  return "just now";
}

const clean = (v?: string) => (v && v.trim() && v.trim().toLowerCase() !== "unknown" ? v.trim() : "");

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="px-4 py-3">
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd dir="auto" className="mt-1 break-words text-sm leading-relaxed">{children}</dd>
    </div>
  );
}

export function ResearchSection({ sponsor, readOnly }: { sponsor: Sponsor | null; readOnly: boolean }) {
  const { profile } = useAuth();
  const [busy, setBusy] = useState(false);
  if (!sponsor) return null;
  const brief = parse(sponsor.aiBrief);
  const canRun = !readOnly || profile?.role === "admin" || profile?.id === sponsor.ownerId;

  async function run() {
    if (!sponsor) return;
    setBusy(true);
    await requestAnalysis(sponsor.id);
    toast.success("Research started. It'll appear here in about a minute.");
    setTimeout(() => setBusy(false), 4000);
  }

  if (!brief) {
    return (
      <div className="space-y-3 rounded-2xl border border-line bg-raised p-4">
        <span className="relative inline-flex h-7 items-center overflow-hidden rounded-full bg-amber/15 px-3 text-xs font-semibold text-amber">
          <span aria-hidden className="absolute inset-0 animate-pulse bg-amber/20 motion-reduce:animate-none" />
          <span className="relative">Researching in the background…</span>
        </span>
        <p className="text-sm text-muted">The AI is reading about this company. This usually takes about a minute.</p>
        {canRun && (
          <button type="button" onClick={() => void run()} disabled={busy} className={cn("inline-flex h-10 items-center rounded-xl border border-line px-4 text-sm font-semibold hover:bg-fg/5 disabled:opacity-50", FOCUS)}>
            Run research now
          </button>
        )}
      </div>
    );
  }

  const at = toDate(sponsor.aiBriefAt);
  const stale = (sponsor.aiBriefPain ?? "") !== (sponsor.painPoint ?? "");
  const rows: [string, string][] = [
    ["What they do", clean(brief.overview)],
    ["Market", clean(brief.market)],
    ["Lately", clean(brief.momentum)],
    ["What they need", clean(brief.needs)],
    ["Their pain", clean(brief.pain)],
    ["Why it matters", clean(brief.painWhy)],
  ];
  const levers = (brief.levers ?? []).map((l) => clean(l)).filter(Boolean);
  const angle = clean(brief.angle);
  const sources = (brief.sources ?? []).filter((s) => s?.url && /^https?:\/\//i.test(s.url));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex h-7 items-center rounded-full bg-mint/15 px-3 text-xs font-semibold text-mint">Ready</span>
        {at && <span className="text-xs text-muted">updated {ago(at)}</span>}
      </div>
      {stale && (
        <p role="status" className="rounded-xl border border-amber/40 bg-amber/10 px-3 py-2 text-sm text-amber">Pain point changed. Refreshing research…</p>
      )}
      <dl className="divide-y divide-line rounded-2xl border border-line bg-raised">
        {rows.map(([l, v]) => v && <Row key={l} label={l}>{v}</Row>)}
        {levers.length > 0 && (
          <Row label="How we can help">
            <ul className="list-disc space-y-1 ps-5">
              {levers.map((l, i) => <li key={i}>{l}</li>)}
            </ul>
          </Row>
        )}
        {angle && <Row label="Our angle">{angle}</Row>}
      </dl>
      {sources.length > 0 && (
        <ul aria-label="Sources" className="flex flex-wrap gap-2">
          {sources.slice(0, 6).map((s, i) => (
            <li key={`${s.url}-${i}`} className="min-w-0 max-w-full">
              <a href={s.url} target="_blank" rel="noopener noreferrer" className={cn("inline-flex max-w-full items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-xs font-medium text-sky hover:underline", FOCUS)}>
                <span className="truncate">{s.title || s.url.replace(/^https?:\/\/(www\.)?/i, "")}</span>
                <ExternalLink aria-hidden className="size-3 shrink-0" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
