"use client";

import { Check, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  COLLECT_SAFE,
  FOCUS_OPTION,
  isBehind,
  type Focus,
  type MailContent,
  type MailDef,
  type MailRecipient,
} from "@/lib/team-mail";
import { MailPreview, Sheet, mailApi } from "./mail-ui";

const input = "w-full rounded-xl border border-line bg-bg px-3 outline-none focus:border-sky";

function progress(r: MailRecipient, focus: Focus) {
  if (r.role !== "member") return { text: r.role === "hr" ? "HR" : "Admin", tone: "text-muted" };
  if (focus === "collect") return { text: `${r.logged} logged${r.logged >= COLLECT_SAFE ? " · safe" : ""}`, tone: r.logged >= COLLECT_SAFE ? "text-mint" : r.logged === 0 ? "text-coral" : "text-amber" };
  return { text: r.scheduled ? `${r.scheduled} scheduled` : "Nothing scheduled", tone: r.scheduled ? "text-mint" : "text-coral" };
}

/** Who is ticked at the start: everyone, or the people who are behind on the chosen task. */
function preselect(def: MailDef, list: MailRecipient[], f: Focus) {
  return new Set(list.filter((r) => (def.audience !== "progress" ? true : def.rule ? isBehind(r, f, def.rule) : false)).map((r) => r.id));
}

export function SendMail({ def, content, me, onClose, onSent }: { def: MailDef; content: MailContent; me: { name: string; role: string; position: string }; onClose: () => void; onSent: () => void }) {
  const [people, setPeople] = useState<MailRecipient[] | null>(null);
  const [error, setError] = useState("");
  const [focus, setFocus] = useState<Focus>("collect");
  const [fields, setFields] = useState<Record<string, string>>(Object.fromEntries(def.fields.map((f) => [f.key, f.default ?? ""])));
  const [note, setNote] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [onlyBehind, setOnlyBehind] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [touched, setTouched] = useState(false);
  const [testTo, setTestTo] = useState(() => {
    try {
      return localStorage.getItem("teamMailTestTo") ?? "";
    } catch {
      return "";
    }
  });
  const [testBusy, setTestBusy] = useState(false);

  useEffect(() => {
    mailApi<{ recipients: MailRecipient[] }>(`/api/team-mail/recipients${def.audience === "all" ? "?all=1" : ""}`)
      .then((r) => {
        setPeople(r.recipients);
        setPicked(preselect(def, r.recipients, "collect"));
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load the team."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function changeFocus(f: Focus) {
    setFocus(f);
    setConfirm(false);
    if (people) setPicked(preselect(def, people, f));
  }

  const progressive = def.audience === "progress";
  const visible = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (people ?? []).filter((r) => (!t || r.name.toLowerCase().includes(t) || r.email.includes(t)) && (!onlyBehind || (def.rule && isBehind(r, focus, def.rule))));
  }, [people, q, onlyBehind, focus, def.rule]);
  const allVisible = visible.length > 0 && visible.every((r) => picked.has(r.id));
  const missing = def.fields.filter((f) => f.required && !fields[f.key]?.trim());
  const badLink = def.fields.find((f) => f.url && fields[f.key]?.trim() && !/^https?:\/\/\S+$/i.test(fields[f.key].trim()));

  function toggleAll() {
    setPicked((p) => {
      const n = new Set(p);
      for (const r of visible) {
        if (allVisible) n.delete(r.id);
        else n.add(r.id);
      }
      return n;
    });
    setConfirm(false);
  }
  function toggle(id: string) {
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
    setConfirm(false);
  }

  async function send() {
    setBusy(true);
    try {
      const r = await mailApi<{ sent: number; failed: string[] }>("/api/team-mail/send", {
        method: "POST",
        body: JSON.stringify({ id: def.id, focus, fields, note, to: [...picked] }),
      });
      if (r.failed.length) toast.warning(`Sent to ${r.sent}, but ${r.failed.length} failed`, { description: r.failed.join(", ") });
      else toast.success(`Sent to ${r.sent} ${r.sent === 1 ? "person" : "people"}`);
      onSent();
    } catch (e) {
      toast.error("Couldn't send", { description: e instanceof Error ? e.message : "Try again in a moment." });
      setBusy(false);
    }
  }

  async function sendTest() {
    setTouched(true);
    if (missing.length || badLink) return;
    const to = testTo.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      toast.error("Type the email you want the test sent to.");
      return;
    }
    setTestBusy(true);
    try {
      await mailApi("/api/team-mail/send", { method: "POST", body: JSON.stringify({ id: def.id, focus, fields, note, testTo: to }) });
      try {
        localStorage.setItem("teamMailTestTo", to);
      } catch {}
      toast.success(`Test sent to ${to}`, { description: "Open it on your phone in light and dark mode. No member got anything." });
    } catch (e) {
      toast.error("Couldn't send the test", { description: e instanceof Error ? e.message : "Try again in a moment." });
    } finally {
      setTestBusy(false);
    }
  }

  const n = picked.size;
  const blocked = missing.length > 0 || !!badLink || n === 0;

  return (
    <Sheet
      title={`Send: ${def.title}`}
      subtitle={def.goesTo}
      onClose={onClose}
      busy={busy}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm text-muted" aria-live="polite">
            {touched && missing.length > 0 ? `Fill in ${missing.map((m) => m.label.toLowerCase()).join(" and ")} first.` : touched && badLink ? "The link must start with https://" : `${n} selected`}
          </span>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => setShowPreview((v) => !v)} className="h-11 rounded-xl border border-line px-4 text-sm font-semibold hover:bg-fg/5 lg:hidden">
              {showPreview ? "Hide preview" : "Preview"}
            </button>
            {confirm ? (
              <>
                <button type="button" disabled={busy} onClick={() => setConfirm(false)} className="h-11 rounded-xl border border-line px-4 text-sm font-semibold hover:bg-fg/5">Back</button>
                <button type="button" disabled={busy} onClick={() => void send()} className="h-11 rounded-xl bg-mint px-5 text-sm font-semibold text-[#071a33] disabled:opacity-40">
                  {busy ? "Sending…" : `Yes, send to ${n}`}
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={busy || !people}
                onClick={() => {
                  setTouched(true);
                  if (!blocked) setConfirm(true);
                }}
                className={`h-11 rounded-xl bg-sky px-5 text-sm font-semibold text-[#071a33] disabled:opacity-40 ${blocked && touched ? "opacity-60" : ""}`}
              >
                {n === 0 ? "Pick people" : `Send to ${n} ${n === 1 ? "person" : "people"}`}
              </button>
            )}
          </div>
        </div>
      }
    >
      <div className="grid gap-6 p-5 lg:grid-cols-[1fr_minmax(0,400px)]">
        <div className="space-y-5">
          {def.askFocus && (
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium">Which task?</legend>
              <div className="inline-flex rounded-full border border-line p-0.5">
                {(["collect", "emails"] as const).map((f) => (
                  <button key={f} type="button" aria-pressed={focus === f} onClick={() => changeFocus(f)} className={`h-9 rounded-full px-4 text-sm font-semibold ${focus === f ? "bg-sky text-[#071a33]" : "text-muted hover:text-fg"}`}>
                    {FOCUS_OPTION[f]}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-muted">
                {focus === "collect" ? `Behind means fewer than ${COLLECT_SAFE} companies logged this month.` : "Behind means no emails scheduled or sent this month."}
              </p>
            </fieldset>
          )}

          {def.fields.map((f) => (
            <label key={f.key} className="block">
              <span className="mb-1.5 block text-sm font-medium">
                {f.label}
                {!f.required && <span className="font-normal text-muted"> (optional)</span>}
              </span>
              <input
                value={fields[f.key] ?? ""}
                onChange={(e) => setFields((x) => ({ ...x, [f.key]: e.target.value }))}
                placeholder={f.placeholder}
                inputMode={f.url ? "url" : undefined}
                aria-invalid={touched && (f.required && !fields[f.key]?.trim())}
                className={`${input} h-11 ${touched && f.required && !fields[f.key]?.trim() ? "border-coral" : ""}`}
              />
            </label>
          ))}

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">
              Extra note <span className="font-normal text-muted">(optional, added under the text)</span>
            </span>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={1000} className={`${input} py-2.5`} />
          </label>

          <section aria-labelledby="test-h" className="rounded-2xl border border-dashed border-line p-4">
            <h3 id="test-h" className="text-sm font-medium">Test first</h3>
            <p className="mt-0.5 text-xs text-muted">Sends this email only to the address you type, with sample numbers. No member gets anything.</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <label className="min-w-0 flex-1">
                <span className="sr-only">Test email address</span>
                <input type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="you@gmail.com" autoComplete="email" className={`${input} h-11`} />
              </label>
              <button type="button" onClick={() => void sendTest()} disabled={testBusy || busy} className="h-11 rounded-xl border border-sky px-4 text-sm font-semibold text-sky hover:bg-sky/10 disabled:opacity-40">
                {testBusy ? "Sending…" : "Send test"}
              </button>
            </div>
          </section>

          <section aria-labelledby="who-h">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h3 id="who-h" className="text-sm font-medium">Who gets it</h3>
              <div className="flex gap-1.5">
                <button type="button" onClick={toggleAll} disabled={!visible.length} className="h-9 rounded-full border border-line px-3 text-sm font-semibold hover:bg-fg/5 disabled:opacity-40">
                  {allVisible ? "Clear all" : q || onlyBehind ? "Select shown" : "Select all"}
                </button>
                {progressive && (
                  <button type="button" onClick={() => setPicked(preselect(def, people ?? [], focus))} className="h-9 rounded-full border border-line px-3 text-sm font-semibold hover:bg-fg/5">
                    Only behind
                  </button>
                )}
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <label className="relative min-w-0 flex-1">
                <span className="sr-only">Search people</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" className={`${input} h-10 pl-9`} />
              </label>
              {progressive && (
                <label className="inline-flex h-10 items-center gap-2 rounded-xl border border-line px-3 text-sm">
                  <input type="checkbox" checked={onlyBehind} onChange={(e) => setOnlyBehind(e.target.checked)} className="size-4 accent-[var(--sky)]" />
                  Show only people behind
                </label>
              )}
            </div>

            <div className="mt-2 rounded-2xl border border-line">
              {error ? (
                <p role="alert" className="p-4 text-sm text-coral">{error}</p>
              ) : !people ? (
                <p className="p-4 text-sm text-muted">Loading the team…</p>
              ) : visible.length === 0 ? (
                <p className="p-4 text-sm text-muted">No one matches. Clear the search or the filter.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {visible.map((r) => {
                    const p = progress(r, focus);
                    const on = picked.has(r.id);
                    return (
                      <li key={r.id}>
                        <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3.5 py-2 hover:bg-fg/[0.03]">
                          <input type="checkbox" checked={on} onChange={() => toggle(r.id)} className="peer sr-only" />
                          <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-md border peer-focus-visible:outline-2 peer-focus-visible:outline-sky ${on ? "border-sky bg-sky text-[#071a33]" : "border-line"}`}>
                            {on && <Check className="size-3.5" strokeWidth={3} />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{r.name}</span>
                            <span className="block truncate text-xs text-muted">{r.email}</span>
                          </span>
                          <span className={`shrink-0 text-xs font-medium ${p.tone}`}>{p.text}</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            {def.audience === "progress" && <p className="mt-1.5 text-xs text-muted">Excuse someone by unticking them. They won&apos;t get this email.</p>}
          </section>
        </div>

        <div className={`${showPreview ? "block" : "hidden"} lg:block`}>
          <MailPreview def={def} content={content} fields={fields} focus={focus} note={note} me={me} recipient={people?.find((r) => picked.has(r.id) && r.role === "member")} />
        </div>
      </div>
    </Sheet>
  );
}
