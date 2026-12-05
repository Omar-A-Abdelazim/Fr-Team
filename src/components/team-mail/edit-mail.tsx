"use client";

import { useState } from "react";
import { toast } from "sonner";
import type { CustomMail, MailContent, MailDef, MailRecipient } from "@/lib/team-mail";
import { MailPreview, Sheet, mailApi } from "./mail-ui";

const input = "w-full rounded-xl border border-line bg-bg px-3 outline-none focus:border-sky";

export function EditMail({
  def,
  content,
  edited,
  me,
  all,
  onClose,
  onSaved,
}: {
  def: MailDef;
  content: MailContent;
  edited: boolean;
  me: { name: string; role: string; position: string };
  onClose: () => void;
  all: MailRecipient[];
  onSaved: (s: { overrides: Partial<Record<string, MailContent>>; custom: CustomMail[] }) => void;
}) {
  const [c, setC] = useState(content);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof MailContent) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setC((x) => ({ ...x, [k]: e.target.value }));
  const empty = !c.subject.trim() || !c.heading.trim() || !c.body.trim() || !c.button.trim();
  const same = JSON.stringify(c) === JSON.stringify(content);

  async function save(reset = false) {
    setBusy(true);
    try {
      const r = await mailApi<{ overrides: Partial<Record<string, MailContent>>; custom: CustomMail[] }>("/api/team-mail", {
        method: "PUT",
        body: JSON.stringify(reset ? { action: "reset", id: def.id } : { action: "save", id: def.id, content: c }),
      });
      onSaved(r);
    } catch (e) {
      toast.error("Couldn't save", { description: e instanceof Error ? e.message : "Try again in a moment." });
      setBusy(false);
    }
  }

  const tokens = ["{name}", "{sender}", "{contacts}", ...def.fields.map((f) => `{${f.key}}`), ...(def.askFocus ? ["{focus}", "{status}"] : [])];

  return (
    <Sheet
      title={`Edit: ${def.title}`}
      subtitle="Change the wording once and it stays for everyone."
      onClose={onClose}
      busy={busy}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          {edited && !def.custom ? (
            <button type="button" disabled={busy} onClick={() => void save(true)} className="h-11 rounded-xl border border-line px-4 text-sm font-semibold hover:bg-fg/5 disabled:opacity-40">
              Back to the original wording
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={onClose} className="h-11 rounded-xl border border-line px-4 text-sm font-semibold hover:bg-fg/5">Cancel</button>
            <button type="button" disabled={busy || empty || same} onClick={() => void save()} className="h-11 rounded-xl bg-sky px-5 text-sm font-semibold text-[#071a33] disabled:opacity-40">
              {busy ? "Saving…" : "Save changes"}
            </button>
          </div>
        </div>
      }
    >
      <div className="grid gap-6 p-5 lg:grid-cols-[1fr_minmax(0,420px)]">
        <div className="space-y-4">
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
            <textarea value={c.body} onChange={set("body")} rows={8} maxLength={3000} className={`${input} py-2.5 leading-relaxed`} />
            <span className="mt-1.5 block text-xs text-muted">A blank line starts a new paragraph.</span>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Button text</span>
            <input value={c.button} onChange={set("button")} maxLength={60} className={`${input} h-11`} />
          </label>
          <p className="rounded-2xl bg-fg/[0.04] p-3 text-sm text-muted">
            Words in braces are filled in when you send:{" "}
            {tokens.map((t) => (
              <code key={t} className="mx-0.5 rounded bg-fg/[0.08] px-1.5 py-0.5 text-fg">{t}</code>
            ))}
          </p>
        </div>
        <MailPreview def={def} content={c} fields={{}} focus="collect" me={me} people={all} />
      </div>
    </Sheet>
  );
}
