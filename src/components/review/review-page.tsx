"use client";

import { AlertTriangle, CalendarDays, Check, Mail, Pencil, Phone, RotateCcw, Search, Sparkles, Trash2, User, X } from "lucide-react";
import { Facebook, Instagram, Linkedin } from "@/components/all-sponsors/icons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { EditSponsor } from "@/components/member/add-sponsor";
import { Sheet, mailApi } from "@/components/team-mail/mail-ui";
import { EVENT_META, TYPE_COLOR } from "@/lib/constants";
import { useAuth } from "@/lib/firebase/auth-context";
import { useSponsors, type SponsorPatch } from "@/lib/firebase/data";
import { DELETION_REVIEWER, REVIEWERS, reviewerName, reviewerOf, splitAmong, type ReviewerKey } from "@/lib/review";
import { GROUP_LABEL, GROUP_OF, collectPointsFor } from "@/lib/scoring";
import { currentAiCheck, linkIssues } from "@/lib/ai-check";
import type { Sponsor } from "@/types";

type Show = "todo" | "done" | "all";
type Deleted = { id: string; name: string; partnerType: string; ownerName: string; email: string; contactName: string; phone: string; deletedByName: string; deletedAt: string; deleteReason: string };

const when = (iso?: string | null) => {
  const t = iso ? Date.parse(iso) : 0;
  return t ? new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(t) : "";
};

function linkOf(v: string, ig = false) {
  const u = v.trim();
  if (/^https?:\/\//i.test(u)) return u;
  if (ig && (u.startsWith("@") || (!u.includes(".") && !u.includes("/")))) return `https://instagram.com/${u.replace(/^@/, "")}`;
  return `https://${u}`;
}

export function ReviewPage() {
  const { profile } = useAuth();
  const me = reviewerOf(profile);
  const { sponsors, loading } = useSponsors();
  const [tab, setTab] = useState<ReviewerKey | "all">(me ?? "all");
  const [show, setShow] = useState<Show>("todo");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string>("");
  const [editing, setEditing] = useState<Sponsor | null>(null);
  const [deleting, setDeleting] = useState<Sponsor | null>(null);
  const [why, setWhy] = useState("");

  const split = useMemo(() => splitAmong(sponsors), [sponsors]);

  // companies each checker deleted: they still count as done on that checker's card
  const [filtered, setFiltered] = useState<Record<string, number>>({});
  const refreshFiltered = useCallback(() => {
    mailApi<{ counts: Record<string, number> }>("/api/review/deleted?counts=1")
      .then((r) => setFiltered(r.counts))
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!me) return;
    refreshFiltered();
    const t = setInterval(refreshFiltered, 60_000);
    return () => clearInterval(t);
  }, [me, refreshFiltered]);
  const groups = useMemo(() => {
    const g = Object.fromEntries(REVIEWERS.map((r) => [r.key, [] as Sponsor[]])) as Record<ReviewerKey, Sponsor[]>;
    for (const s of sponsors) g[split.get(s.id)!].push(s);
    return g;
  }, [sponsors, split]);

  // Save the split for companies not dealt out yet, so it never moves after that.
  const fresh = useMemo(() => sponsors.filter((s) => !s.reviewer).length, [sponsors]);
  useEffect(() => {
    if (!me || loading || fresh === 0) return;
    mailApi("/api/review", { method: "POST", body: JSON.stringify({ action: "assign", id: "all" }) }).catch(() => {});
  }, [me, loading, fresh]);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (tab === "all" ? sponsors : groups[tab])
      .filter((s) => (show === "all" ? true : show === "done" ? !!s.checkedBy : !s.checkedBy))
      .filter((s) => !t || [s.name, s.contactName, s.email, s.phone, s.ownerName].some((v) => (v ?? "").toLowerCase().includes(t)))
      .sort((a, b) => Number(!!a.checkedBy) - Number(!!b.checkedBy) || (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
  }, [tab, groups, sponsors, show, q]);

  // The AI looks at every company without anyone pressing a button: your own list first, then the rest,
  // one at a time with a pause, so the free AI quota lasts. The cron does the same on the live site.
  const aiTodo = useMemo(() => {
    if (!me) return [] as string[];
    const missing = sponsors.filter((s) => !currentAiCheck(s));
    const mine = missing.filter((s) => split.get(s.id) === me);
    const rest = missing.filter((s) => split.get(s.id) !== me);
    const byAge = (a: Sponsor, b: Sponsor) => (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
    return [...mine.sort(byAge), ...rest.sort(byAge)].map((s) => s.id);
  }, [me, sponsors, split]);
  // what the AI is doing per company right now, so a row with no opinion never looks like a pass
  const [aiState, setAiState] = useState<Record<string, AiRow>>({});
  const [aiRun, setAiRun] = useState<{ doneNow: number; msPer: number; pausedUntil: number | null; why: string }>({
    doneNow: 0,
    msPer: 0,
    pausedUntil: null,
    why: "",
  });
  const runAiCheck = useCallback(async (id: string): Promise<{ ok: true } | { ok: false; why: string; quota: boolean }> => {
    setAiState((m) => ({ ...m, [id]: { state: "checking" } }));
    const t0 = Date.now();
    const res = await mailApi("/api/review", { method: "POST", body: JSON.stringify({ id, action: "aicheck" }) })
      .then(() => ({ ok: true as const }))
      .catch((e: unknown) => {
        const why = e instanceof Error ? e.message : "Something went wrong.";
        return { ok: false as const, why, quota: /quota|limit/i.test(why) };
      });
    const took = Date.now() - t0;
    setAiState((m) => {
      const next = { ...m };
      // a used-up quota isn't this company's fault: it goes back in the queue
      if (res.ok || res.quota) delete next[id];
      else next[id] = { state: "failed", why: res.why };
      return next;
    });
    if (res.ok) setAiRun((r) => ({ ...r, doneNow: r.doneNow + 1, msPer: r.doneNow ? (r.msPer * r.doneNow + took) / (r.doneNow + 1) : took }));
    return res;
  }, []);
  const aiQueue = useRef<string[]>([]);
  useEffect(() => {
    aiQueue.current = aiTodo;
  }, [aiTodo]);
  useEffect(() => {
    if (!me || loading) return;
    let stop = false;
    const tried = new Set<string>();
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    void (async () => {
      let fails = 0;
      while (!stop) {
        const id = aiQueue.current.find((x) => !tried.has(x));
        if (!id) {
          await wait(15_000); // new companies may come in
          continue;
        }
        tried.add(id);
        const r = await runAiCheck(id);
        if (stop) break;
        if (r.ok) {
          fails = 0;
          setAiRun((x) => (x.pausedUntil || x.why ? { ...x, pausedUntil: null, why: "" } : x));
          await wait(AI_GAP);
          continue;
        }
        fails++;
        if (r.quota || fails >= 3) {
          // the free AI quota is shared with email research, so back off instead of hammering it
          if (r.quota) tried.delete(id);
          fails = 0;
          setAiRun((x) => ({ ...x, pausedUntil: Date.now() + AI_PAUSE, why: r.quota ? "the AI's free limit is used up for now" : r.why }));
          await wait(AI_PAUSE);
          setAiRun((x) => ({ ...x, pausedUntil: null }));
        } else await wait(20_000);
      }
    })();
    return () => {
      stop = true;
    };
  }, [me, loading, runAiCheck]);
  const aiDone = sponsors.length - aiTodo.length;
  const nowChecking = sponsors.find((s) => aiState[s.id]?.state === "checking")?.name;
  const minsLeft = aiRun.doneNow >= 2 ? Math.ceil((aiTodo.length * (aiRun.msPer + AI_GAP)) / 60_000) : 0;
  const aiLine = !aiTodo.length
    ? "The AI has looked at every company."
    : aiRun.pausedUntil
      ? `The AI has looked at ${aiDone} of ${sponsors.length} companies. Paused: ${aiRun.why}. It tries again at ${new Date(aiRun.pausedUntil).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} while this page is open.`
      : `The AI has looked at ${aiDone} of ${sponsors.length} companies and keeps going while this page is open.${nowChecking ? ` Now checking ${nowChecking}.` : ""}${minsLeft ? ` About ${minsLeft} min left at this pace.` : ""}`;

  // After a tick, move to the next company so the checker can keep going without hunting for it.
  const focusNext = useRef<string | null>(null);
  const tryFocusNext = useCallback(() => {
    const id = focusNext.current;
    if (!id) return;
    const el = document.querySelector<HTMLButtonElement>(`[data-check="${id}"]`);
    if (!el) return;
    focusNext.current = null;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);
  useEffect(tryFocusNext, [list, tryFocusNext]);

  const act = useCallback(async (s: Sponsor, body: Record<string, unknown>, ok: string) => {
    setBusy(s.id);
    try {
      await mailApi("/api/review", { method: "POST", body: JSON.stringify({ id: s.id, ...body }) });
      if (ok) toast.success(ok);
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong. Try again.");
      return false;
    } finally {
      setBusy("");
    }
  }, []);

  if (!profile) return null;
  if (!me) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-line bg-raised p-6 text-center">
        <h1 className="font-display text-2xl font-bold">Data check</h1>
        <p className="mt-2 text-sm text-muted">This page is for Omar, Basmala, Shehab and Taher.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="font-display text-3xl font-bold">Data check</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Every company is split between the four of you. Open each one, fix what&apos;s wrong, and tick it when it&apos;s right. Delete it if the whole entry is wrong: the points come off the person who logged it. When you finish yours, help someone else.
        </p>
        {!loading && sponsors.length > 0 && (
          <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-muted">
            <Sparkles className="size-3.5 text-sky" aria-hidden />
            {aiLine}
          </p>
        )}
      </header>

      <section aria-label="Progress" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {REVIEWERS.map((r) => {
          const gone = filtered[r.key] ?? 0;
          const total = groups[r.key].length + gone;
          const done = groups[r.key].filter((s) => s.checkedBy).length + gone;
          const pct = total ? Math.round((100 * done) / total) : 0;
          const active = tab === r.key;
          return (
            <button
              key={r.key}
              type="button"
              onClick={() => setTab(r.key)}
              aria-pressed={active}
              className={`rounded-2xl border p-4 text-left transition-colors ${active ? "border-sky bg-sky/10" : "border-line bg-raised hover:bg-fg/[0.03]"}`}
            >
              <span className="flex items-center justify-between gap-2 text-sm font-semibold">
                {r.name}
                {r.key === me && <span className="rounded-full bg-sky px-2 py-0.5 text-[11px] font-bold text-[#071a33]">You</span>}
              </span>
              <span className="mt-1 block font-display text-3xl font-bold tabular-nums">
                {done}
                <span className="text-lg text-muted">/{total}</span>
              </span>
              <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-fg/10">
                <span className="block h-full rounded-full bg-mint" style={{ width: `${pct}%` }} />
              </span>
              <span className="mt-1.5 block text-xs text-muted">{total - done ? `${total - done} left` : total ? "All done" : "Nothing yet"}</span>
              {gone > 0 && (
                <span className="mt-2 block rounded-md bg-coral/20 px-2 py-1 text-xs font-semibold text-coral">
                  {gone} filtered out
                </span>
              )}
            </button>
          );
        })}
      </section>

      <section aria-labelledby="list-h" className="rounded-3xl border border-line bg-raised">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3 sm:px-5">
          <h2 id="list-h" className="mr-auto font-display text-lg font-semibold">
            {tab === "all" ? "Everyone's companies" : tab === me ? "Your companies" : `${reviewerName(tab)}'s companies`}
          </h2>
          <label className="relative w-full sm:w-56">
            <span className="sr-only">Search</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Company, contact, email…" className="h-10 w-full rounded-xl border border-line bg-bg pl-9 pr-3 text-sm outline-none focus:border-sky" />
          </label>
          <div role="group" aria-label="Show" className="inline-flex rounded-full border border-line p-0.5 text-sm font-semibold">
            {([["todo", "To check"], ["done", "Checked"], ["all", "All"]] as const).map(([k, l]) => (
              <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)} className={`h-8 pointer-coarse:h-11 rounded-full px-3 ${show === k ? "bg-sky text-[#071a33]" : "text-muted hover:text-fg"}`}>
                {l}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => setTab("all")} aria-pressed={tab === "all"} className={`h-9 pointer-coarse:h-11 rounded-full border px-3 text-sm font-semibold ${tab === "all" ? "border-sky text-sky" : "border-line text-muted hover:text-fg"}`}>
            Everyone
          </button>
        </div>

        {loading ? (
          <p className="p-5 text-sm text-muted">Loading companies…</p>
        ) : list.length === 0 ? (
          <p className="p-6 text-sm text-muted">
            {show === "todo" ? "Nothing left to check here. Pick someone else's card above to help them." : q ? "No company matches your search." : "No companies here yet."}
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {list.map((s) => {
              const done = !!s.checkedBy;
              const t = GROUP_OF[s.partnerType] ?? s.partnerType;
              return (
                <li key={s.id} className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
                  <button
                    type="button"
                    disabled={busy === s.id}
                    data-check={s.id}
                    onClick={async () => {
                      if (!done) {
                        const i = list.findIndex((x) => x.id === s.id);
                        focusNext.current = list.slice(i + 1).find((x) => !x.checkedBy)?.id ?? null;
                      }
                      const ok = await act(s, { action: done ? "uncheck" : "check" }, "");
                      if (ok) tryFocusNext();
                      else focusNext.current = null;
                    }}
                    aria-label={done ? `Mark ${s.name} as not checked` : `Mark ${s.name} as checked`}
                    aria-pressed={done}
                    className={`mt-0.5 grid size-7 pointer-coarse:size-11 shrink-0 place-items-center rounded-lg border-2 transition-colors disabled:opacity-50 ${done ? "border-mint bg-mint text-[#071a33]" : "border-line hover:border-sky"}`}
                  >
                    {done && <Check className="size-4" strokeWidth={3} aria-hidden />}
                  </button>

                  <div className={`min-w-0 flex-1 transition-opacity ${done ? "opacity-45" : ""}`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`font-semibold ${done ? "line-through decoration-2" : ""}`}>{s.name}</span>
                      <span className="rounded-full px-2 py-0.5 text-[11px] font-medium" style={{ color: TYPE_COLOR[s.partnerType], background: `color-mix(in srgb, ${TYPE_COLOR[s.partnerType]} 15%, transparent)` }}>
                        {GROUP_LABEL[t] ?? t}
                      </span>
                      {tab === "all" && <span className="text-xs text-muted">· {reviewerName(split.get(s.id)!)}&apos;s list</span>}
                    </div>
                    <dl className={`mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted ${done ? "line-through" : ""}`}>
                      <div className="flex items-center gap-1.5">
                        <dt><User className="size-3.5" aria-label="Contact" /></dt>
                        <dd className={s.contactName ? "text-fg" : "text-amber"}>{s.contactName || "No contact name"}</dd>
                      </div>
                      <div className="flex min-w-0 items-center gap-1.5">
                        <dt><Mail className="size-3.5" aria-label="Email" /></dt>
                        <dd className="truncate">{s.email || "No email"}</dd>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <dt><Phone className="size-3.5" aria-label="Phone" /></dt>
                        <dd>{s.phone || "No phone"}</dd>
                      </div>
                    </dl>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 text-xs text-muted">
                        <CalendarDays className="size-3.5" aria-label="Events" />
                        {s.events?.length ? s.events.map((e) => EVENT_META[e]?.label ?? e).join(", ") : <span className="text-amber">No event picked</span>}
                      </span>
                      {[
                        { v: s.facebook, Icon: Facebook, label: "Facebook" },
                        { v: s.instagram, Icon: Instagram, label: "Instagram" },
                        { v: s.linkedin, Icon: Linkedin, label: "LinkedIn" },
                      ]
                        .filter((x) => x.v?.trim())
                        .map(({ v, Icon, label }) => (
                          <a
                            key={label}
                            href={linkOf(v!, label === "Instagram")}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={v}
                            aria-label={`Open ${label} for ${s.name}`}
                            className="grid size-8 pointer-coarse:size-11 place-items-center rounded-full border border-line text-muted no-underline hover:bg-fg/10 hover:text-fg"
                          >
                            <Icon className="size-4" aria-hidden />
                          </a>
                        ))}
                    </div>
                    <DataHints s={s} state={aiState[s.id]} paused={!!aiRun.pausedUntil} onRetry={() => void runAiCheck(s.id)} />
                    <p className="mt-1 text-xs text-muted">
                      Logged by {s.ownerName}
                      {done && <span className="no-underline"> · checked by {s.checkedByName} {when(s.checkedAt)}</span>}
                    </p>
                  </div>

                  <div className="flex shrink-0 gap-1.5">
                    <button type="button" onClick={() => setEditing(s)} aria-label={`Edit ${s.name}`} title="Fix details" className="grid size-10 pointer-coarse:size-11 place-items-center rounded-full border border-line hover:bg-fg/5">
                      <Pencil className="size-4" aria-hidden />
                    </button>
                    <button type="button" onClick={() => { setWhy(""); setDeleting(s); }} aria-label={`Delete ${s.name}`} title="Delete" className="grid size-10 pointer-coarse:size-11 place-items-center rounded-full border border-line text-muted hover:bg-coral/10 hover:text-coral">
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {me === DELETION_REVIEWER && <DeletedList />}

      <EditSponsor
        key={editing?.id ?? "closed"}
        sponsor={editing}
        memberMode
        onClose={() => setEditing(null)}
        onSave={async (patch: SponsorPatch) => {
          if (!editing) return false;
          const ok = await act(editing, { action: "edit", patch }, `${patch.name ?? editing.name} saved and ticked`);
          if (ok) setEditing(null);
          return ok;
        }}
      />

      {deleting && (
        <Sheet
          title={`Delete ${deleting.name}?`}
          subtitle={`${deleting.ownerName} loses ${collectPointsFor(deleting.partnerType, !!deleting.sharedFrom)} points for it.`}
          onClose={() => setDeleting(null)}
          busy={busy === deleting.id}
          footer={
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleting(null)} disabled={busy === deleting.id} className="h-11 rounded-xl border border-line px-4 text-sm font-semibold hover:bg-fg/5">Keep it</button>
              <button
                type="button"
                disabled={busy === deleting.id}
                onClick={async () => {
                  const s = deleting;
                  if (await act(s, { action: "delete", why }, `Deleted ${s.name}. Points taken off ${s.ownerName}.`)) {
                    setDeleting(null);
                    refreshFiltered();
                  }
                }}
                className="h-11 rounded-xl bg-coral px-5 text-sm font-semibold text-[#071a33] disabled:opacity-40"
              >
                {busy === deleting.id ? "Deleting…" : "Delete company"}
              </button>
            </div>
          }
        >
          <div className="space-y-3 p-5 text-sm">
            <p className="text-muted">Delete only when the whole entry is wrong. If just a field is wrong, fix it with the pencil instead. Omar can see and undo every delete.</p>
            <label className="block">
              <span className="mb-1.5 block font-medium">Why? <span className="font-normal text-muted">(optional, Omar sees it)</span></span>
              <input value={why} onChange={(e) => setWhy(e.target.value)} maxLength={300} placeholder="Fake company, wrong email, repeated…" className="h-11 w-full rounded-xl border border-line bg-bg px-3 outline-none focus:border-sky" />
            </label>
          </div>
        </Sheet>
      )}
    </div>
  );
}

/** What looks off about a company: link rules right away, plus the AI's opinion once it has looked. Only hints. */
type AiRow = { state: "checking" } | { state: "failed"; why: string };
/** Pause between AI checks, and how long to wait when the free AI limit is used up. */
const AI_GAP = 3_000;
const AI_PAUSE = 5 * 60_000;

/** Every row says where the AI stands: issues, looks fine, checking, waiting, or couldn't check. */
function DataHints({ s, state, paused, onRetry }: { s: Sponsor; state?: AiRow; paused: boolean; onRetry: () => void }) {
  const links = linkIssues(s);
  const ai = currentAiCheck(s);
  const notes = [...links.map((i) => i.note), ...(ai?.issues ?? []).map((i) => i.note)];
  const status = ai ? null : state?.state === "checking" ? (
    <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-sky">
      <Sparkles className="size-3.5 animate-pulse motion-reduce:animate-none" aria-hidden /> AI is checking this one…
    </p>
  ) : state?.state === "failed" ? (
    <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
      <span className="inline-flex items-center gap-1">
        <Sparkles className="size-3.5" aria-hidden /> The AI couldn&apos;t check this one: {state.why}
      </span>
      <button type="button" onClick={onRetry} className="rounded-full border border-line px-2.5 py-1 pointer-coarse:py-3 font-semibold text-fg hover:bg-fg/5">
        Try again
      </button>
    </p>
  ) : (
    <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-muted">
      <Sparkles className="size-3.5" aria-hidden /> {paused ? "Not checked by the AI yet. Waiting for the AI's limit to reset." : "Not checked by the AI yet. It's in the queue."}
    </p>
  );
  if (notes.length) {
    return (
      <>
      <div className="mt-2 flex items-start gap-2 rounded-xl border border-amber/40 bg-amber/10 px-3 py-2 text-xs no-underline">
        <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber" aria-hidden />
        <div className="min-w-0">
          <p className="font-semibold text-fg">Worth a second look</p>
          <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-muted">
            {notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </div>
      </div>
      {status && <div>{status}</div>}
      </>
    );
  }
  if (!ai) return status;
  return (
    <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-mint">
      <Sparkles className="size-3.5" aria-hidden /> Looks fine
    </p>
  );
}

/** Omar only: what the others deleted, with undo. */
function DeletedList() {
  const [items, setItems] = useState<Deleted[] | null>(null);
  const [busy, setBusy] = useState("");
  const load = useCallback(() => {
    mailApi<{ items: Deleted[] }>("/api/review/deleted")
      .then((r) => setItems(r.items))
      .catch(() => setItems([]));
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  async function act(d: Deleted, action: "restore" | "dismiss") {
    setBusy(d.id);
    try {
      await mailApi("/api/review/deleted", { method: "POST", body: JSON.stringify({ id: d.id, action }) });
      setItems((x) => (x ?? []).filter((i) => i.id !== d.id));
      toast.success(action === "restore" ? `${d.name} is back, with its points` : `Removed ${d.name} from this list`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section aria-labelledby="del-h" className="rounded-3xl border border-coral/40 bg-raised">
      <div className="flex items-center justify-between gap-2 border-b border-line px-5 py-4">
        <h2 id="del-h" className="font-display text-lg font-semibold">
          Deleted by the checkers {items?.length ? <span className="text-muted">({items.length})</span> : null}
        </h2>
        <span className="text-xs text-muted">Only you see this</span>
      </div>
      {!items ? (
        <p className="p-5 text-sm text-muted">Loading…</p>
      ) : items.length === 0 ? (
        <p className="p-5 text-sm text-muted">Nothing deleted yet.</p>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((d) => (
            <li key={d.id} className="flex flex-wrap items-start gap-3 px-5 py-3.5">
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-semibold">{d.name}</p>
                <p className="text-muted">
                  {[d.contactName, d.email, d.phone].filter(Boolean).join(" · ") || "No contact details"}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  Logged by {d.ownerName} · deleted by <b className="text-fg">{d.deletedByName}</b> {when(d.deletedAt)}
                  {d.deleteReason && <span> · “{d.deleteReason}”</span>}
                </p>
              </div>
              <div className="flex gap-1.5">
                <button type="button" disabled={busy === d.id} onClick={() => void act(d, "restore")} className="inline-flex h-10 pointer-coarse:h-11 items-center gap-1.5 rounded-full border border-line px-3 text-sm font-semibold hover:bg-fg/5 disabled:opacity-40">
                  <RotateCcw className="size-4" aria-hidden /> Undo
                </button>
                <button type="button" disabled={busy === d.id} onClick={() => void act(d, "dismiss")} aria-label={`Agree and remove ${d.name} from this list`} title="Agree, remove from list" className="grid size-10 pointer-coarse:size-11 place-items-center rounded-full border border-line text-muted hover:bg-fg/5 disabled:opacity-40">
                  <X className="size-4" aria-hidden />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
