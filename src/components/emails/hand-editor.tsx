"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown, Copy, Lightbulb, Loader2, RefreshCw, SpellCheck, Undo2 } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { auth } from "@/lib/firebase/client";
import { cn } from "@/lib/utils";

const EASE = [0.16, 1, 0.3, 1] as const;
const SUBJECT_WARN = 70;
const CLOSING_RE = /^\s*(best|kind regards|regards|thank|looking forward)/i;

export type TextPair = { subject: string; body: string };
type Where = "opening" | "middle" | "before closing" | "subject";
type Suggestion = { title: string; text: string; where: Where };
type Suggested = { items: Suggestion[]; researched: boolean };
type FixState = { prev: TextPair | null; changes: string[]; open: boolean };
type Highlight = { field: "subject" | "body"; start: number; end: number; fade: boolean };

const WHERE_LABEL: Record<Where, string> = {
  opening: "Opening",
  middle: "Middle",
  "before closing": "Before closing",
  subject: "Subject",
};

/** Suggestions are fetched once per draft; kept here so they survive switching modes. */
const suggestCache = new Map<string, Suggested>();

const wordCount = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

async function postJson<T>(url: string, payload: unknown): Promise<T> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error("Sign in again to continue.");
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok || data.error) throw new Error(data.error || `That didn't work (error ${res.status}).`);
  return data;
}

/** Puts `text` on its own paragraph at `at`, tidying the blank lines around it. */
function paragraphAt(body: string, at: number, text: string) {
  const before = body.slice(0, at).replace(/\s+$/, "");
  const after = body.slice(at).replace(/^\s+/, "");
  const head = before ? `${before}\n\n` : "";
  const tail = after ? `\n\n${after}` : "";
  return { body: head + text + tail, start: head.length, end: head.length + text.length };
}

function closingOffset(body: string) {
  const lines = body.split("\n");
  const hits: number[] = [];
  let off = 0;
  const offsets: number[] = [];
  lines.forEach((l, i) => {
    offsets.push(off);
    if (CLOSING_RE.test(l)) hits.push(i);
    off += l.length + 1;
  });
  const near = hits.find((i) => i >= lines.length - 8);
  const pick = near ?? hits[hits.length - 1];
  return pick === undefined ? body.length : offsets[pick];
}

function insertIntoBody(body: string, s: Suggestion, cursor: number | null) {
  if (s.where === "opening") {
    const nl = body.indexOf("\n");
    return paragraphAt(body, nl === -1 ? body.length : nl, s.text);
  }
  if (s.where === "middle" && cursor !== null) {
    const at = Math.min(Math.max(cursor, 0), body.length);
    const midLine = at > 0 && at < body.length && body[at - 1] !== "\n" && body[at] !== "\n";
    if (midLine) {
      const before = body.slice(0, at);
      const after = body.slice(at);
      const pre = /\s$/.test(before) ? "" : " ";
      const post = /^[\s.,;:!?]/.test(after) ? "" : " ";
      const start = before.length + pre.length;
      return { body: before + pre + s.text + post + after, start, end: start + s.text.length };
    }
    return paragraphAt(body, at, s.text);
  }
  return paragraphAt(body, closingOffset(body), s.text);
}

export function HandEditor({
  id,
  sponsorId,
  company,
  painPoint,
  purpose,
  subject,
  body,
  aiDraft,
  aiWriting,
  onChange,
}: {
  id: string;
  sponsorId: string;
  company: string;
  painPoint: string;
  purpose: string;
  subject: string;
  body: string;
  /** The AI draft kept alongside this one, if any. */
  aiDraft: TextPair | null;
  aiWriting: boolean;
  onChange: (p: Partial<TextPair>) => void;
}) {
  const reduce = useReducedMotion();
  const taRef = useRef<HTMLTextAreaElement>(null);
  const sel = useRef<number | null>(null);
  const hlTimers = useRef<number[]>([]);
  const [fix, setFix] = useState<FixState | null>(null);
  const [fixing, setFixing] = useState(false);
  const [fixError, setFixError] = useState("");
  const [sugOpen, setSugOpen] = useState(false);
  const [sug, setSug] = useState<Suggested | null>(() => suggestCache.get(id) ?? null);
  const [sugLoading, setSugLoading] = useState(false);
  const [sugError, setSugError] = useState("");
  const [hl, setHl] = useState<Highlight | null>(null);

  useLayoutEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [body]);

  const blank = !subject.trim() && !body.trim();

  function edit(p: Partial<TextPair>) {
    setFix(null);
    onChange(p);
  }

  function flash(h: Omit<Highlight, "fade">) {
    hlTimers.current.forEach((t) => window.clearTimeout(t));
    setHl({ ...h, fade: false });
    hlTimers.current = [
      window.setTimeout(() => setHl((cur) => (cur ? { ...cur, fade: true } : cur)), 60),
      window.setTimeout(() => setHl(null), 1800),
    ];
  }

  async function fixMistakes() {
    if (fixing || !body.trim()) return;
    setFixing(true);
    setFixError("");
    try {
      const d = await postJson<{ subject?: string; body?: string; changes?: string[] }>("/api/emails/polish", { subject, body });
      const ns = d.subject ?? subject;
      const nb = d.body ?? body;
      if (ns === subject && nb === body) {
        setFix({ prev: null, changes: [], open: false });
      } else {
        setFix({ prev: { subject, body }, changes: d.changes ?? [], open: false });
        onChange({ subject: ns, body: nb });
      }
    } catch (e) {
      setFixError(e instanceof Error ? e.message : "Something went wrong. Try again.");
    } finally {
      setFixing(false);
    }
  }

  async function loadSuggestions() {
    if (sugLoading) return;
    setSugLoading(true);
    setSugError("");
    try {
      const d = await postJson<{ suggestions?: Suggestion[]; researched?: boolean }>("/api/emails/suggest", {
        sponsorId,
        company,
        body,
        purpose,
        painPoint,
      });
      const next = { items: d.suggestions ?? [], researched: d.researched !== false };
      suggestCache.set(id, next);
      setSug(next);
    } catch (e) {
      setSugError(e instanceof Error ? e.message : "Suggestions didn't load. Try again.");
    } finally {
      setSugLoading(false);
    }
  }

  function toggleSuggestions() {
    const next = !sugOpen;
    setSugOpen(next);
    if (next && !sug && !sugLoading) void loadSuggestions();
  }

  function insert(s: Suggestion) {
    setFix(null);
    if (s.where === "subject") {
      onChange({ subject: s.text });
      flash({ field: "subject", start: 0, end: s.text.length });
      return;
    }
    const el = taRef.current;
    const cursor = el && document.activeElement === el ? el.selectionStart : sel.current;
    const r = insertIntoBody(body, s, cursor);
    sel.current = r.end;
    onChange({ body: r.body });
    flash({ field: "body", start: r.start, end: r.end });
  }

  async function copy(s: Suggestion) {
    try {
      await navigator.clipboard.writeText(s.text);
      toast.success("Suggestion copied");
    } catch {
      toast.error("Couldn't copy. Select the text and copy it by hand.");
    }
  }

  const changeCount = fix?.changes.length ?? 0;
  const fixCount = Math.max(changeCount, 1);
  const hlBody = hl?.field === "body" ? hl : null;
  const hlClass = (fade: boolean) => cn("rounded bg-gold/40 transition-colors duration-[1400ms]", fade && "bg-transparent");

  return (
    <div className="space-y-3">
      <div>
        <label htmlFor={`hs-${id}`} className="mb-1.5 block text-sm font-medium">
          Subject
        </label>
        <input
          id={`hs-${id}`}
          dir="auto"
          value={subject}
          onChange={(e) => edit({ subject: e.target.value })}
          className={cn(
            "h-12 w-full rounded-xl border border-line px-3.5 text-base font-semibold outline-none transition-colors duration-[1400ms] focus:border-sky",
            hl?.field === "subject" && !hl.fade ? "bg-gold/40" : "bg-bg",
          )}
        />
        <span className={cn("mt-1 block text-xs tabular-nums", subject.length > SUBJECT_WARN ? "text-amber" : "text-muted")} aria-live="polite">
          {subject.length} characters
          {subject.length > SUBJECT_WARN && " · Long subjects get cut off. Aim for 70 or fewer."}
        </span>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-3">
          <label htmlFor={`hb-${id}`} className="text-sm font-medium">
            Email body
          </label>
          {aiDraft?.body.trim() && blank && (
            <button
              type="button"
              onClick={() => edit({ subject: aiDraft.subject, body: aiDraft.body })}
              className="inline-flex h-8 items-center rounded-md px-1 text-xs font-semibold text-sky underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky"
            >
              Start from the AI draft
            </button>
          )}
        </div>
        <div className="relative rounded-xl border border-line bg-bg transition-colors duration-150 focus-within:border-sky">
          {hlBody && (
            <div
              aria-hidden
              dir="auto"
              className="pointer-events-none absolute inset-0 overflow-hidden whitespace-pre-wrap break-words px-3.5 py-3 text-base leading-relaxed text-transparent"
            >
              {body.slice(0, hlBody.start)}
              <mark className={cn(hlClass(hlBody.fade), "text-transparent")}>{body.slice(hlBody.start, hlBody.end)}</mark>
              {body.slice(hlBody.end)}
            </div>
          )}
          <textarea
            id={`hb-${id}`}
            ref={taRef}
            dir="auto"
            rows={10}
            value={body}
            placeholder={`Write your email to ${company}…`}
            onChange={(e) => {
              sel.current = e.target.selectionStart;
              edit({ body: e.target.value });
            }}
            onSelect={(e) => {
              sel.current = e.currentTarget.selectionStart;
            }}
            className="relative block w-full resize-none overflow-hidden rounded-xl bg-transparent px-3.5 py-3 text-base leading-relaxed outline-none"
          />
        </div>
        <span className="mt-1 block text-xs tabular-nums text-muted" aria-live="polite">
          {wordCount(body)} {wordCount(body) === 1 ? "word" : "words"}
        </span>
        {aiWriting && !aiDraft?.body.trim() && <p className="mt-1 text-xs text-muted">The AI draft is still being written. You can switch to it when it&apos;s ready.</p>}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void fixMistakes()}
          disabled={fixing || !body.trim()}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-line px-3.5 text-sm font-semibold transition-colors duration-150 hover:bg-fg/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky disabled:cursor-not-allowed disabled:opacity-40"
        >
          {fixing ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <SpellCheck className="size-4" aria-hidden />}
          {fixing ? "Checking…" : "Fix mistakes"}
        </button>
        <button
          type="button"
          onClick={toggleSuggestions}
          aria-expanded={sugOpen}
          aria-controls={`sg-${id}`}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-line px-3.5 text-sm font-semibold transition-colors duration-150 hover:bg-fg/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky"
        >
          <Lightbulb className="size-4" aria-hidden />
          Suggestions
          <motion.span animate={{ rotate: sugOpen ? 180 : 0 }} transition={{ duration: reduce ? 0 : 0.2 }} className="grid">
            <ChevronDown className="size-4" aria-hidden />
          </motion.span>
        </button>
      </div>

      <div aria-live="polite">
        {fixError && (
          <p role="alert" className="text-xs text-coral">
            {fixError}
          </p>
        )}
        {fix && !fix.prev && <p className="text-xs text-muted">No mistakes found.</p>}
        {fix?.prev && (
          <div className="rounded-xl border border-line bg-bg px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-x-3">
              <button
                type="button"
                onClick={() => setFix((f) => (f ? { ...f, open: !f.open } : f))}
                aria-expanded={fix.open}
                className="inline-flex min-h-10 items-center gap-1.5 font-semibold focus-visible:outline-2 focus-visible:outline-sky"
              >
                {fixCount} {fixCount === 1 ? "fix" : "fixes"}
                {changeCount > 0 && (
                  <>
                    <span className="font-normal text-muted">{!fix.open && `: ${fix.changes[0]}${changeCount > 1 ? ", …" : ""}`}</span>
                    <ChevronDown className={cn("size-3.5 shrink-0 transition-transform duration-200", fix.open && "rotate-180")} aria-hidden />
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (fix.prev) onChange(fix.prev);
                  setFix(null);
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2 font-semibold text-sky hover:underline focus-visible:outline-2 focus-visible:outline-sky"
              >
                <Undo2 className="size-3.5" aria-hidden /> Undo
              </button>
            </div>
            {fix.open && changeCount > 0 && (
              <ul dir="auto" className="mb-1 list-disc space-y-0.5 pl-5 text-muted">
                {fix.changes.map((c, i) => (
                  <li key={i} className="break-words">
                    {c}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <AnimatePresence initial={false}>
        {sugOpen && (
          <motion.div
            id={`sg-${id}`}
            initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
            animate={reduce ? { opacity: 1 } : { height: "auto", opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: EASE }}
            className="overflow-hidden"
          >
            <div className="space-y-2 rounded-xl border border-line bg-bg p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">Ideas for this email</p>
                <button
                  type="button"
                  onClick={() => void loadSuggestions()}
                  disabled={sugLoading}
                  className="grid size-10 place-items-center rounded-lg text-muted transition-colors hover:bg-fg/5 hover:text-fg focus-visible:outline-2 focus-visible:outline-sky disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <RefreshCw className={cn("size-4", sugLoading && "animate-spin")} aria-hidden />
                  <span className="sr-only">Refresh suggestions</span>
                </button>
              </div>

              {sugLoading && !sug && (
                <div role="status" className="space-y-2" aria-label="Loading suggestions">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="h-16 animate-pulse rounded-lg bg-line" />
                  ))}
                </div>
              )}

              {sugError && (
                <p role="alert" className="text-xs text-coral">
                  {sugError}
                </p>
              )}

              {sug && !sug.researched && (
                <p className="text-xs text-muted">Research for this company is still running; suggestions may be general.</p>
              )}

              {sug && sug.items.length === 0 && !sugLoading && <p className="text-sm text-muted">No suggestions came back. Try Refresh.</p>}

              {sug && sug.items.length > 0 && (
                <ul className={cn("space-y-2 transition-opacity duration-150", sugLoading && "opacity-50")}>
                  {sug.items.map((s, i) => (
                    <li key={i} className="rounded-lg border border-line bg-raised p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="min-w-0 break-words text-sm font-semibold">{s.title}</span>
                        <span className="rounded-full border border-line px-2 py-0.5 text-[11px] font-semibold text-muted">{WHERE_LABEL[s.where] ?? s.where}</span>
                      </div>
                      <p dir="auto" className="mt-1.5 whitespace-pre-wrap break-words text-sm text-muted">
                        {s.text}
                      </p>
                      <div className="mt-2 flex gap-2">
                        <button
                          type="button"
                          onClick={() => insert(s)}
                          className="inline-flex h-10 items-center rounded-lg bg-sky px-3.5 text-sm font-semibold text-[#071a33] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky"
                        >
                          Insert
                        </button>
                        <button
                          type="button"
                          onClick={() => void copy(s)}
                          className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-semibold hover:bg-fg/5 focus-visible:outline-2 focus-visible:outline-sky"
                        >
                          <Copy className="size-3.5" aria-hidden /> Copy
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
