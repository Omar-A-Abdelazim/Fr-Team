"use client";

import { ArrowLeft, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/lib/firebase/auth-context";
import { addHrNote, deleteHrNote, useHrNotes } from "@/lib/firebase/data";
import { INACTIVE_DAYS, daysSince } from "@/lib/hr";
import { GROUP_LABEL, PARTNER_GROUPS, formatWeekRange } from "@/lib/scoring";
import { EmptyStats, MemberDot, ago, useFreshHrStats } from "./common";

export function HrMemberPage() {
  const { uid: raw } = useParams<{ uid: string }>();
  const uid = decodeURIComponent(raw ?? "");
  const { profile } = useAuth();
  const { stats, loading, now, busy } = useFreshHrStats();
  const notes = useHrNotes(uid);
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);

  const m = stats?.members.find((x) => x.id === uid);
  const back = (
    <Link href="/hr" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
      <ArrowLeft className="size-4" aria-hidden />
      Team stats
    </Link>
  );

  if (!stats) return <div className="mx-auto max-w-5xl space-y-4">{back}<EmptyStats loading={loading || busy} /></div>;
  if (!m)
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        {back}
        <p className="rounded-3xl border border-line bg-raised p-6 text-sm text-muted">This person isn&apos;t an active FR member, so there are no stats for them.</p>
      </div>
    );

  const weekly = stats.weeks.map((w, i) => ({ w, p: m.weekly[i] ?? { collect: 0, deal: 0, refusal: 0, total: 0 } })).reverse();
  const maxWeek = Math.max(1, ...weekly.map((x) => x.p.total));
  const maxGroup = Math.max(1, ...PARTNER_GROUPS.map((g) => m.groups[g].logged));
  const idle = daysSince(m.lastActive, now);

  async function save() {
    if (!profile || !text.trim()) return;
    setSaving(true);
    try {
      await addHrNote(uid, text, { id: profile.id, name: profile.name });
      setText("");
      toast.success("Note saved");
    } catch {
      toast.error("Couldn't save the note", { description: "Check your connection and try again." });
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    try {
      await deleteHrNote(id);
      toast.success("Note deleted");
    } catch {
      toast.error("Couldn't delete the note");
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {back}
      <header className="flex flex-wrap items-center gap-4">
        <MemberDot name={m.name} color={m.color} photoURL={m.photoURL} size={56} />
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-bold">{m.name}</h1>
          <p className="text-sm text-muted">
            {m.position || "FR member"} · last active {ago(m.lastActive, now).toLowerCase()}
            {idle >= INACTIVE_DAYS && <span className="ml-2 rounded-full bg-amber/20 px-2 py-0.5 text-xs font-semibold text-fg">Inactive</span>}
          </p>
        </div>
      </header>

      <section aria-label="Totals" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["Total points", m.points.total, `${m.points.collect} data · ${m.points.deal} deal · ${m.points.refusal} refusal`],
          ["This week", m.weekly[0]?.total ?? 0, "points since Saturday"],
          ["Companies logged", m.logged, `${m.contacted} contacted${m.waiting ? ` · ${m.waiting} waiting for review` : ""}`],
          ["Emails sent", m.emails.sent, `${m.emails.replied} replies · ${m.emails.accepted} accepted · ${m.emails.refused} refused`],
        ].map(([label, value, sub]) => (
          <div key={label as string} className="rounded-2xl border border-line bg-raised p-4">
            <p className="text-sm text-muted">{label}</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums">{value}</p>
            <p className="mt-1 text-xs text-muted">{sub}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section aria-labelledby="types-h" className="rounded-3xl border border-line bg-raised p-5">
          <h2 id="types-h" className="font-display text-lg font-semibold">By type</h2>
          <ul className="mt-4 space-y-4">
            {PARTNER_GROUPS.map((g) => {
              const x = m.groups[g];
              return (
                <li key={g}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium">{GROUP_LABEL[g]}</span>
                    <span className="tabular-nums text-muted">
                      <span className="font-semibold text-fg">{x.logged}</span> logged · {x.deals} deals · {x.refused} refused · {x.points} pts
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 rounded-full bg-fg/5">
                    <div className="h-full rounded-full bg-sky" style={{ width: `${(x.logged / maxGroup) * 100}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-labelledby="weeks-h" className="rounded-3xl border border-line bg-raised p-5">
          <h2 id="weeks-h" className="font-display text-lg font-semibold">Points per week</h2>
          <ul className="mt-4 space-y-1.5">
            {weekly.map(({ w, p }) => (
              <li key={w.start} className="grid grid-cols-[7.5rem_minmax(0,1fr)_2.5rem] items-center gap-2 text-xs">
                <span className="whitespace-nowrap text-muted">{formatWeekRange(Date.parse(w.start), Date.parse(w.end), now)}</span>
                <span className="h-3 rounded-full bg-fg/5">
                  <span className="block h-full rounded-full bg-gold" style={{ width: `${(p.total / maxWeek) * 100}%` }} />
                </span>
                <span className="text-right font-semibold tabular-nums">{p.total}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section aria-labelledby="notes-h" className="rounded-3xl border border-line bg-raised p-5">
        <h2 id="notes-h" className="font-display text-lg font-semibold">HR notes</h2>
        <p className="mt-1 text-sm text-muted">Only HR and the admins with HR view can see these. {m.name.split(" ")[0]} can&apos;t.</p>
        <label htmlFor="note" className="mt-4 block text-sm font-medium">Add a note</label>
        <textarea
          id="note"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={2000}
          rows={3}
          placeholder="Feedback, a check-in, a warning, a shout-out"
          className="mt-1.5 w-full rounded-xl border border-line bg-raised px-3 py-2 text-base"
        />
        <div className="mt-2 flex justify-end">
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving || !text.trim()}
            className="h-10 rounded-full bg-sky px-5 text-sm font-semibold text-[#071a33] disabled:opacity-40"
          >
            {saving ? "Saving" : "Save note"}
          </button>
        </div>
        <ul className="mt-4 space-y-3">
          {notes.map((n) => (
            <li key={n.id} className="rounded-2xl border border-line p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs text-muted">
                  {n.authorName || "HR"} · {new Date(n.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                </p>
                {(n.authorId === profile?.id || profile?.role === "admin") && (
                  <button
                    type="button"
                    onClick={() => void remove(n.id)}
                    aria-label="Delete note"
                    title="Delete note"
                    className="grid size-9 place-items-center rounded-full text-muted hover:bg-fg/5 hover:text-coral"
                  >
                    <Trash2 className="size-4" />
                  </button>
                )}
              </div>
              <p className="mt-1 whitespace-pre-wrap text-sm">{n.text}</p>
            </li>
          ))}
          {notes.length === 0 && <li className="text-sm text-muted">No notes yet.</li>}
        </ul>
      </section>
    </div>
  );
}
