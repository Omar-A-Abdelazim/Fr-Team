"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Eye, Paperclip, RefreshCw, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { countdown, formatWhen } from "@/components/scheduled/format";
import { formatRelative } from "@/components/sent/meta";
import { cancelScheduled, type ScheduledEmail } from "@/lib/firebase/data";
import { cn } from "@/lib/utils";

const EASE = [0.16, 1, 0.3, 1] as const;
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky";
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea,[tabindex]:not([tabindex="-1"])';
const WEEK = 7 * 24 * 3600 * 1000;

const STATUS: Record<ScheduledEmail["status"], { label: string; color: string }> = {
  scheduled: { label: "Scheduled", color: "var(--amber)" },
  sending: { label: "Sending", color: "var(--sky)" },
  sent: { label: "Sent", color: "var(--mint)" },
  failed: { label: "Failed", color: "var(--coral)" },
};

function Pill({ status }: { status: ScheduledEmail["status"] }) {
  const m = STATUS[status];
  return (
    <span className="inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold" style={{ background: `color-mix(in srgb, ${m.color} 14%, transparent)`, color: m.color }}>
      <span aria-hidden className="size-1.5 rounded-full" style={{ background: m.color }} />
      {m.label}
    </span>
  );
}

/** Ticks every second while something goes out within the hour, otherwise every 30 s. */
function useNow(soonest: number | null) {
  const [now, setNow] = useState(() => Date.now());
  const fast = soonest !== null && soonest - now < 3600 * 1000;
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), fast ? 1000 : 30000);
    return () => clearInterval(t);
  }, [fast]);
  return now;
}

type Batch = { id: string; sendAt: string; items: ScheduledEmail[] };

export function ScheduledList({ items, loading }: { items: ScheduledEmail[]; loading: boolean }) {
  const [preview, setPreview] = useState<ScheduledEmail | null>(null);
  const soonest = useMemo(() => {
    const t = items.filter((i) => i.status === "scheduled" || i.status === "sending").map((i) => new Date(i.sendAt).getTime());
    return t.length ? Math.min(...t) : null;
  }, [items]);
  const now = useNow(soonest);

  const batches = useMemo<Batch[]>(() => {
    const map = new Map<string, Batch>();
    for (const i of items) {
      if (i.status === "sent" && now - new Date(i.sendAt).getTime() > WEEK) continue;
      const id = i.batchId || i.sendAt;
      const b = map.get(id) ?? { id, sendAt: i.sendAt, items: [] };
      b.items.push(i);
      map.set(id, b);
    }
    const all = [...map.values()];
    const active = (b: Batch) => b.items.some((i) => i.status === "scheduled" || i.status === "sending");
    const up = all.filter(active).sort((a, b) => a.sendAt.localeCompare(b.sendAt));
    const done = all.filter((b) => !active(b)).sort((a, b) => b.sendAt.localeCompare(a.sendAt));
    return [...up, ...done];
  }, [items, now]);

  if (loading) return <div className="h-56 animate-pulse rounded-2xl border border-line bg-raised" aria-busy="true" aria-label="Loading scheduled emails" />;
  if (batches.length === 0) return <EmptyScheduled />;

  return (
    <div className="space-y-5">
      {batches.map((b) => (
        <BatchCard key={b.id} batch={b} now={now} onPreview={setPreview} />
      ))}
      <PreviewPanel item={preview} onClose={() => setPreview(null)} />
    </div>
  );
}

function BatchCard({ batch, now, onPreview }: { batch: Batch; now: number; onPreview: (i: ScheduledEmail) => void }) {
  const pending = batch.items.filter((i) => i.status === "scheduled");
  const live = batch.items.some((i) => i.status === "scheduled" || i.status === "sending");
  const [busy, setBusy] = useState(false);

  async function cancelAll() {
    setBusy(true);
    const r = await Promise.allSettled(pending.map((i) => cancelScheduled(i.id)));
    setBusy(false);
    const ok = r.filter((x) => x.status === "fulfilled").length;
    if (ok === r.length) toast.success(ok === 1 ? "Cancelled" : `Cancelled ${ok} emails`);
    else toast.error(`Couldn't cancel ${r.length - ok} of ${r.length} emails. Try again in a moment.`);
  }

  return (
    <section aria-label={`Emails for ${formatWhen(batch.sendAt)}`} className="rounded-2xl border border-line bg-raised">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
        <h2 className="font-display text-base font-bold sm:text-lg">
          {formatWhen(batch.sendAt)}
          <span className="font-sans text-sm font-medium text-muted"> · {live ? countdown(batch.sendAt, now) : formatRelative(batch.sendAt, now)}</span>
        </h2>
        {pending.length > 1 && (
          <ConfirmButton
            label="Cancel all"
            title={`Cancel all ${pending.length} emails in this batch?`}
            confirm={`Cancel ${pending.length} emails`}
            busy={busy}
            onConfirm={() => void cancelAll()}
          />
        )}
      </header>
      <ul className="divide-y divide-line">
        <AnimatePresence initial={false}>
          {batch.items.map((i) => (
            <Row key={i.id} item={i} onPreview={onPreview} />
          ))}
        </AnimatePresence>
      </ul>
    </section>
  );
}

function Row({ item, onPreview }: { item: ScheduledEmail; onPreview: (i: ScheduledEmail) => void }) {
  const [busy, setBusy] = useState(false);
  async function cancel() {
    setBusy(true);
    try {
      await cancelScheduled(item.id);
      toast.success("Cancelled");
    } catch {
      setBusy(false);
      toast.error("Couldn't cancel this email. Try again in a moment.");
    }
  }
  return (
    <motion.li layout="position" exit={{ opacity: 0 }} transition={{ duration: 0.2, ease: EASE }} className="space-y-2.5 px-4 py-3.5 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-48">
          <p className="truncate font-semibold" dir="auto">{item.company || item.to}</p>
          <p className="truncate text-sm text-muted">{item.to}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Pill status={item.status} />
          <button type="button" onClick={() => onPreview(item)} className={cn("inline-flex h-10 items-center gap-1.5 rounded-xl border border-line px-3 text-sm font-semibold hover:bg-fg/5", FOCUS)}>
            <Eye aria-hidden className="size-4" /> Preview
          </button>
          {item.status === "scheduled" && (
            <ConfirmButton label="Cancel" title={`Cancel the email to ${item.company || item.to}?`} confirm="Cancel email" busy={busy} onConfirm={() => void cancel()} />
          )}
          {item.status === "failed" && (
            <Link href={`/app/emails?to=${encodeURIComponent(item.sponsorId)}`} className={cn("inline-flex h-10 items-center gap-1.5 rounded-xl bg-gold px-3 text-sm font-semibold text-[#071a33]", FOCUS)}>
              <RefreshCw aria-hidden className="size-4" /> Retry now
            </Link>
          )}
        </div>
      </div>
      <p className="truncate text-sm" dir="auto">{item.subject}</p>
      {item.attachments?.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Attachments">
          {item.attachments.map((a, k) => (
            <li key={`${a.filename}-${k}`} className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs text-muted">
              <Paperclip aria-hidden className="size-3 shrink-0" />
              <span className="truncate">{a.filename}</span>
            </li>
          ))}
        </ul>
      )}
      {item.status === "failed" && (
        <p role="alert" className="text-sm text-coral">
          {item.error || "This email didn't go out."}
        </p>
      )}
    </motion.li>
  );
}

/** A button that opens a small named confirmation before doing something destructive. */
function ConfirmButton({ label, title, confirm, busy, onConfirm }: { label: string; title: string; confirm: string; busy: boolean; onConfirm: () => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    keepRef.current?.focus();
    const onDown = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={wrap} className="relative">
      <button
        ref={trigger}
        type="button"
        disabled={busy}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn("inline-flex h-10 items-center gap-1.5 rounded-xl border border-line px-3 text-sm font-semibold text-coral hover:bg-coral/10 disabled:opacity-50", FOCUS)}
      >
        <X aria-hidden className="size-4" /> {busy ? "Cancelling…" : label}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label={title}
            initial={{ opacity: 0, y: reduce ? 0 : -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15, ease: EASE }}
            className="absolute right-0 top-full z-20 mt-2 w-[min(18rem,calc(100vw-2rem))] rounded-2xl border border-line bg-bg p-4 shadow-xl"
          >
            <p className="text-sm font-semibold">{title}</p>
            <p className="mt-1 text-xs text-muted">It won&apos;t be sent. You can write it again from My emails.</p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onConfirm();
                }}
                className={cn("h-10 flex-1 rounded-xl bg-coral px-3 text-sm font-semibold text-[#071a33]", FOCUS)}
              >
                {confirm}
              </button>
              <button ref={keepRef} type="button" onClick={() => setOpen(false)} className={cn("h-10 rounded-xl border border-line px-3 text-sm font-semibold hover:bg-fg/5", FOCUS)}>
                Keep it
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function PreviewPanel({ item, onClose }: { item: ScheduledEmail | null; onClose: () => void }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const isOpen = !!item;

  useEffect(() => {
    if (!isOpen) return;
    const prev = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    function onKey(ev: KeyboardEvent) {
      if (ev.key === "Escape") return onClose();
      if (ev.key !== "Tab" || !ref.current) return;
      const els = Array.from(ref.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (!els.length) return;
      const first = els[0];
      const last = els[els.length - 1];
      if (ev.shiftKey && document.activeElement === first) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && document.activeElement === last) {
        ev.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {item && (
        <motion.div className="fixed inset-0 z-40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          <div className="absolute inset-0 bg-[#071a33]/60 backdrop-blur-sm" onClick={onClose} aria-hidden />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby="sched-preview-title"
            initial={reduce ? { opacity: 0 } : { x: "100%" }}
            animate={reduce ? { opacity: 1 } : { x: 0 }}
            exit={reduce ? { opacity: 0 } : { x: "100%" }}
            transition={{ duration: 0.28, ease: EASE }}
            className="absolute inset-y-0 right-0 flex w-full flex-col border-l border-line bg-bg shadow-2xl sm:max-w-xl"
          >
            <div className="flex items-start gap-3 border-b border-line bg-raised p-5">
              <div className="min-w-0 flex-1">
                <h2 id="sched-preview-title" dir="auto" className="font-display text-xl font-bold leading-tight break-words">
                  {item.subject}
                </h2>
                <p className="mt-1 truncate text-sm text-muted">
                  To {item.company ? `${item.company} · ` : ""}
                  {item.to}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <Pill status={item.status} />
                  <span className="text-xs text-muted">{formatWhen(item.sendAt)}</span>
                </div>
              </div>
              <button ref={closeRef} type="button" onClick={onClose} aria-label="Close preview" className={cn("grid size-11 shrink-0 place-items-center rounded-full hover:bg-fg/5", FOCUS)}>
                <X aria-hidden className="size-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto min-h-0 overscroll-contain p-5">
              <p className="whitespace-pre-line text-sm leading-relaxed break-words" dir="auto">
                {item.body}
              </p>
              {item.attachments?.length > 0 && (
                <ul className="mt-5 flex flex-wrap gap-1.5" aria-label="Attachments">
                  {item.attachments.map((a, k) => (
                    <li key={`${a.filename}-${k}`} className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-xs text-muted">
                      <Paperclip aria-hidden className="size-3 shrink-0" />
                      <span className="truncate">{a.filename}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function EmptyScheduled() {
  const reduce = useReducedMotion();
  return (
    <div className="grid place-items-center rounded-3xl border border-dashed border-line px-6 py-16 text-center">
      <motion.svg
        width="104"
        height="96"
        viewBox="0 0 104 96"
        aria-hidden
        className="mb-6"
        animate={reduce ? undefined : { y: [0, -6, 0] }}
        transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
      >
        <rect x="6" y="14" width="92" height="74" rx="14" fill="var(--bg-raised)" stroke="var(--line)" strokeWidth="2" />
        <path d="M6 38h92V28a14 14 0 0 0-14-14H20A14 14 0 0 0 6 28z" fill="var(--sky)" opacity=".85" />
        <rect x="26" y="4" width="8" height="18" rx="4" fill="var(--fg)" />
        <rect x="70" y="4" width="8" height="18" rx="4" fill="var(--fg)" />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
          <circle key={n} cx={26 + (n % 4) * 17.3} cy={54 + Math.floor(n / 4) * 17} r="3.5" fill={n === 5 ? "var(--gold)" : "var(--fg-muted)"} opacity={n === 5 ? 1 : 0.35} />
        ))}
      </motion.svg>
      <h2 className="font-display text-2xl font-bold">Nothing scheduled</h2>
      <p className="mt-1.5 max-w-sm text-muted">Write your emails, then pick Schedule on the last step to send them at the right time.</p>
      <Link href="/app/emails" className={cn("mt-6 inline-flex h-11 items-center rounded-full bg-gold px-6 font-semibold text-[#071a33]", FOCUS)}>
        Write emails
      </Link>
    </div>
  );
}
