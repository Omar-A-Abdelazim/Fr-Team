"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, CalendarClock, CalendarDays, Check, Loader2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { auth } from "@/lib/firebase/client";
import { cn } from "@/lib/utils";
import { dateValue, formatWhen, timeValue } from "@/components/scheduled/format";

const EASE = [0.16, 1, 0.3, 1] as const;
const FIELD = "h-11 w-full rounded-xl border border-line bg-bg px-3.5 outline-none transition-colors duration-150 focus:border-sky";
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky";
const MIN_AHEAD_MS = 5 * 60 * 1000;
const MAX_AHEAD_MS = 30 * 24 * 3600 * 1000;

export type SendMode = "now" | "schedule";

export function ModeToggle({ value, onChange, disabled }: { value: SendMode; onChange: (m: SendMode) => void; disabled?: boolean }) {
  const id = useId();
  const reduce = useReducedMotion();
  const opts: { key: SendMode; label: string }[] = [
    { key: "now", label: "Send now" },
    { key: "schedule", label: "Schedule" },
  ];
  return (
    <div role="radiogroup" aria-label="When to send" className="inline-grid w-full grid-cols-2 rounded-full border border-line bg-raised p-1 sm:w-72">
      {opts.map((o) => {
        const active = value === o.key;
        return (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(o.key)}
            className={cn(
              "relative h-10 rounded-full text-sm font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60",
              FOCUS,
              active ? "text-[#071a33]" : "text-muted hover:text-fg",
            )}
          >
            {active && (
              <motion.span
                layoutId={`mode-pill-${id}`}
                aria-hidden
                className="absolute inset-0 rounded-full bg-gold"
                transition={reduce ? { duration: 0 } : { duration: 0.25, ease: EASE }}
              />
            )}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function at(offsetDays: number, h: number, m = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  d.setHours(h, m, 0, 0);
  return d;
}

function nextSunday(h: number) {
  const d = new Date();
  const add = (7 - d.getDay()) % 7;
  const c = at(add, h);
  return c.getTime() - Date.now() < MIN_AHEAD_MS ? at(add + 7, h) : c;
}

export function ScheduleForm({
  count,
  busy,
  error,
  onSubmit,
}: {
  count: number;
  busy: boolean;
  /** Server or attachment error shown beside the form's own validation. */
  error: string;
  onSubmit: (sendAt: Date) => void;
}) {
  const [date, setDate] = useState(() => dateValue(at(1, 9)));
  const [time, setTime] = useState("09:00");
  const [local, setLocal] = useState("");
  const dateId = useId();
  const timeId = useId();
  const errId = useId();
  const shown = local || error;

  function pick(d: Date) {
    setDate(dateValue(d));
    setTime(timeValue(d));
    setLocal("");
  }

  function submit() {
    const d = new Date(`${date}T${time}`);
    if (!date || !time || isNaN(d.getTime())) return setLocal("Pick a date and a time.");
    const ahead = d.getTime() - Date.now();
    if (ahead < MIN_AHEAD_MS) return setLocal("Pick a time at least 5 minutes from now.");
    if (ahead > MAX_AHEAD_MS) return setLocal("You can schedule up to 30 days ahead.");
    setLocal("");
    onSubmit(d);
  }

  const chips = [
    { label: "Tomorrow 9:00", get: () => at(1, 9) },
    { label: "Tomorrow 12:00", get: () => at(1, 12) },
    { label: "Sunday 10:00", get: () => nextSunday(10) },
  ];

  return (
    <div className="space-y-4 rounded-2xl border border-line bg-raised p-4 sm:p-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={dateId} className="mb-1.5 block text-sm font-semibold">
            Date
          </label>
          <input id={dateId} type="date" value={date} min={dateValue(new Date())} onChange={(e) => { setDate(e.target.value); setLocal(""); }} aria-describedby={shown ? errId : undefined} aria-invalid={!!shown} className={FIELD} />
        </div>
        <div>
          <label htmlFor={timeId} className="mb-1.5 block text-sm font-semibold">
            Time
          </label>
          <input id={timeId} type="time" value={time} onChange={(e) => { setTime(e.target.value); setLocal(""); }} aria-describedby={shown ? errId : undefined} aria-invalid={!!shown} className={FIELD} />
        </div>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Quick times">
        {chips.map((c) => (
          <button key={c.label} type="button" onClick={() => pick(c.get())} className={cn("h-10 rounded-full border border-line px-4 text-sm font-medium transition-colors duration-150 hover:bg-fg/5", FOCUS)}>
            {c.label}
          </button>
        ))}
      </div>

      <p className="text-sm text-muted">Emails go out within about 5 minutes of this time (Cairo time).</p>

      <AnimatePresence initial={false}>
        {shown && (
          <motion.p
            id={errId}
            role="alert"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: EASE }}
            className="flex items-start gap-2 text-sm text-coral"
          >
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0" />
            {shown}
          </motion.p>
        )}
      </AnimatePresence>

      <button
        type="button"
        onClick={submit}
        disabled={busy || count === 0}
        className={cn("inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gold px-5 font-semibold text-[#071a33] transition-opacity disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto", FOCUS)}
      >
        {busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <CalendarClock aria-hidden className="size-4" />}
        {busy ? "Scheduling…" : `Schedule ${count} ${count === 1 ? "email" : "emails"}`}
      </button>
    </div>
  );
}

type Draft = { to: string; subject: string; body: string; company: string; sponsorId: string };
type Att = { filename: string; url?: string };

/** Posts the batch to the schedule endpoint. Throws an Error with text fit to show the member. */
export async function scheduleEmails(sendAt: Date, items: Draft[], attachments: Att[]) {
  if (attachments.some((a) => !a.url)) {
    throw new Error("Scheduled emails need files uploaded to FR Hub storage. Remove the file and add it again.");
  }
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error("Sign in again to schedule.");
  const res = await fetch("/api/emails/schedule", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      sendAt: sendAt.toISOString(),
      items,
      attachments: attachments.map((a) => ({ filename: a.filename, url: a.url })),
    }),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; count?: number; sendAt?: string; error?: string };
  if (!res.ok || data.ok === false) throw new Error(data.error || `Couldn't schedule the emails (error ${res.status}).`);
  return { count: data.count ?? items.length, sendAt: data.sendAt ?? sendAt.toISOString() };
}

export function ScheduledDone({ count, sendAt, onSee, onHome }: { count: number; sendAt: string; onSee: () => void; onHome: () => void }) {
  const reduce = useReducedMotion();
  const seeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    seeRef.current?.focus();
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="scheduled-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      onKeyDown={(e) => e.key === "Escape" && onHome()}
      className="fixed inset-0 z-50 grid place-items-center bg-bg/95 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md text-center">
        <div className="relative mx-auto mb-7 grid size-28 place-items-center">
          <motion.span
            aria-hidden
            className="absolute inset-0 rounded-full border-2 border-mint/60"
            initial={reduce ? { opacity: 0.6 } : { scale: 0.6, opacity: 0 }}
            animate={reduce ? { opacity: 0.6 } : { scale: [0.6, 1.25, 1.1], opacity: [0, 0.9, 0.5] }}
            transition={{ duration: 0.9, ease: EASE, delay: 0.25 }}
          />
          <motion.span
            className="grid size-20 place-items-center rounded-full bg-mint/15 text-mint"
            initial={reduce ? { opacity: 0 } : { scale: 0.3, opacity: 0, rotate: -12 }}
            animate={reduce ? { opacity: 1 } : { scale: 1, opacity: 1, rotate: 0 }}
            transition={reduce ? { duration: 0.2 } : { type: "spring", stiffness: 260, damping: 16 }}
          >
            <CalendarDays aria-hidden className="size-10" />
          </motion.span>
          <span className="absolute -bottom-1 -right-1 grid size-8 place-items-center rounded-full bg-mint text-[#071a33]">
            <Check aria-hidden className="size-5" strokeWidth={3} />
          </span>
        </div>
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: EASE, delay: reduce ? 0 : 0.3 }}>
          <h2 id="scheduled-title" className="font-display text-2xl font-bold sm:text-3xl">
            {count} {count === 1 ? "email" : "emails"} scheduled for {formatWhen(sendAt)}
          </h2>
          <p className="mt-2 text-muted">They go out from the FR team&apos;s Gmail. You can cancel any of them until then.</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button ref={seeRef} type="button" onClick={onSee} className={cn("h-11 rounded-xl bg-gold px-6 font-semibold text-[#071a33]", FOCUS)}>
              See scheduled emails
            </button>
            <button type="button" onClick={onHome} className={cn("h-11 rounded-xl border border-line px-6 font-semibold hover:bg-fg/5", FOCUS)}>
              Back to home
            </button>
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}
