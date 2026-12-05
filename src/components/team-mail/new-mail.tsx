"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { SITE_PAGES, customToDef, type CustomMail, type MailContent, type MailRecipient, type Tone } from "@/lib/team-mail";
import { MailPreview, Sheet, mailApi } from "./mail-ui";

const input = "w-full rounded-xl border border-line bg-bg px-3 outline-none focus:border-sky";
const TONES: { id: Tone; label: string }[] = [
  { id: "info", label: "Normal" },
  { id: "warn", label: "Reminder" },
  { id: "urgent", label: "Urgent" },
];

export function NewMail({
  me,
  all,
  onClose,
  onCreated,
}: {
  me: { name: string; role: string; position: string };
  all: MailRecipient[];
  onClose: () => void;
  onCreated: (s: { overrides: Partial<Record<string, MailContent>>; custom: CustomMail[] }) => void;
}) {
  const [title, setTitle] = useState("");
  const [tone, setTone] = useState<Tone>("info");
  const [audience, setAudience] = useState<"everyone" | "all">("everyone");
  const [c, setC] = useState<MailContent>({ subject: "", heading: "", body: "", button: "Open FR Hub" });
  const [page, setPage] = useState("/app");
  const [url, setUrl] = useState("");
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);
  const set = (k: keyof MailContent) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setC((x) => ({ ...x, [k]: e.target.value }));

  const link = page === "other" ? url.trim() : page;
  const mail = useMemo<CustomMail>(() => ({ id: "preview", title: title.trim() || "New email", tone, audience, content: c, link: link || "/app", detailLabel: detail.trim() }), [title, tone, audience, c, link, detail]);
  const def = useMemo(() => customToDef(mail), [mail]);
  const problem = !title.trim() ? "Give the email a name." : !c.subject.trim() || !c.heading.trim() || !c.body.trim() || !c.button.trim() ? "Fill in the subject, title, text and button." : page === "other" && !/^https?:\/\/\S+$/i.test(url.trim()) ? "The link must start with https://" : "";

  async function create() {
    setTouched(true);
    if (problem) return;
    setBusy(true);
    try {
      onCreated(await mailApi("/api/team-mail", { method: "PUT", body: JSON.stringify({ action: "create", mail }) }));
    } catch (e) {
      toast.error("Couldn't add the email", { description: e instanceof Error ? e.message : "Try again in a moment." });
      setBusy(false);
    }
  }

  return (
    <Sheet
      title="Add a new email"
      subtitle="It shows up as a card next to the others, with Send, Edit and Preview."
      onClose={onClose}
      busy={busy}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm text-coral" aria-live="polite">{touched ? problem : ""}</span>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={onClose} className="h-11 rounded-xl border border-line px-4 text-sm font-semibold hover:bg-fg/5">Cancel</button>
            <button type="button" disabled={busy} onClick={() => void create()} className="h-11 rounded-xl bg-sky px-5 text-sm font-semibold text-[#071a33] disabled:opacity-40">
              {busy ? "Adding…" : "Add email"}
            </button>
          </div>
        </div>
      }
    >
      <div className="grid gap-6 p-5 lg:grid-cols-[1fr_minmax(0,420px)]">
        <div className="space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Name of the email</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={40} placeholder="Event day reminder" className={`${input} h-11`} />
          </label>

          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Who gets it</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {([["everyone", "Members, Omar and Basmala"], ["all", "Everyone on the site"]] as const).map(([id, label]) => (
                <label key={id} className={`flex h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm ${audience === id ? "border-sky bg-sky/10" : "border-line"}`}>
                  <input type="radio" name="aud" checked={audience === id} onChange={() => setAudience(id)} className="accent-[var(--sky)]" />
                  {label}
                </label>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-muted">You still pick the exact people each time you send.</p>
          </fieldset>

          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">Feel</legend>
            <div className="inline-flex rounded-full border border-line p-0.5">
              {TONES.map((t) => (
                <button key={t.id} type="button" aria-pressed={tone === t.id} onClick={() => setTone(t.id)} className={`h-9 rounded-full px-4 text-sm font-semibold ${tone === t.id ? "bg-sky text-[#071a33]" : "text-muted hover:text-fg"}`}>
                  {t.label}
                </button>
              ))}
            </div>
          </fieldset>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Subject</span>
            <input value={c.subject} onChange={set("subject")} maxLength={200} className={`${input} h-11`} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Title inside the email</span>
            <input value={c.heading} onChange={set("heading")} maxLength={120} className={`${input} h-11`} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Text</span>
            <textarea value={c.body} onChange={set("body")} rows={6} maxLength={3000} className={`${input} py-2.5 leading-relaxed`} />
            <span className="mt-1.5 block text-xs text-muted">A blank line starts a new paragraph. {"{name}"} is the reader&apos;s first name, {"{contacts}"} is Omar and Basmala, and {"{detail}"} is the detail below.</span>
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">Button text</span>
              <input value={c.button} onChange={set("button")} maxLength={60} className={`${input} h-11`} />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">Button opens</span>
              <select value={page} onChange={(e) => setPage(e.target.value)} className={`${input} h-11`}>
                {SITE_PAGES.map((p) => (
                  <option key={p.path} value={p.path}>{p.label}</option>
                ))}
                <option value="other">Another link…</option>
              </select>
            </label>
          </div>
          {page === "other" && (
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium">Link</span>
              <input value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" placeholder="https://…" className={`${input} h-11`} />
            </label>
          )}
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">
              Detail to fill in each time <span className="font-normal text-muted">(optional, like Date or Place)</span>
            </span>
            <input value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={30} placeholder="Leave empty if nothing changes" className={`${input} h-11`} />
          </label>
        </div>
        <MailPreview def={def} content={c} fields={{}} focus="collect" me={me} people={all} />
      </div>
    </Sheet>
  );
}
