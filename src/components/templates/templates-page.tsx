"use client";

import { Copy, Eye, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ANY, FIELD, FOCUS, KINDS, KindChip, Modal, TemplateFilters, filterTemplates, useAllTemplates, wordCount, type LibraryItem } from "@/components/templates/shared";
import { useAuth } from "@/lib/firebase/auth-context";
import { deleteEmailTemplate, saveEmailTemplate } from "@/lib/firebase/data";
import { cn } from "@/lib/utils";

type Draft = { id?: string; title: string; kind: string; body: string };
const BODY_MAX = 8000;

const ACTION = cn("inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-muted transition-colors duration-150 hover:bg-fg/5 hover:text-fg", FOCUS);

function Editor({ draft, onClose }: { draft: Draft | null; onClose: () => void }) {
  return (
    <Modal open={!!draft} onClose={onClose} title={draft?.id ? "Edit template" : "Add template"} titleId="tpl-edit-title" wide>
      {draft && <EditorForm key={draft.id ?? draft.title} draft={draft} onClose={onClose} />}
    </Modal>
  );
}

function EditorForm({ draft, onClose }: { draft: Draft; onClose: () => void }) {
  const { profile } = useAuth();
  const [title, setTitle] = useState(draft.title);
  const [kind, setKind] = useState(draft.kind);
  const [body, setBody] = useState(draft.body);
  const [touched, setTouched] = useState({ title: false, body: false });
  const [saving, setSaving] = useState(false);
  const titleErr = !title.trim() ? "Give it a title." : "";
  const bodyErr = body.trim().length < 40 ? "Paste the full email, at least a few sentences." : "";

  async function save() {
    setTouched({ title: true, body: true });
    if (titleErr || bodyErr) return;
    setSaving(true);
    try {
      await saveEmailTemplate({ id: draft.id, title, kind, body }, profile?.name ?? "Admin");
      toast.success(draft.id ? "Template updated." : "Template added. The AI will learn from it.");
      onClose();
    } catch {
      toast.error("Couldn't save the template. Check your connection and try again.");
      setSaving(false);
    }
  }

  return (
    <>
      <div className="flex-1 space-y-4 overflow-y-auto min-h-0 overscroll-contain p-4 sm:p-5">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Title</span>
          <input dir="auto" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} onBlur={() => setTouched((t) => ({ ...t, title: true }))} aria-invalid={touched.title && !!titleErr} className={cn(FIELD, "h-11")} />
          {touched.title && titleErr && <span role="alert" className="mt-1 block text-xs text-coral">{titleErr}</span>}
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Kind</span>
          <select value={kind} onChange={(e) => setKind(e.target.value)} className={cn(FIELD, "h-11")}>
            <option value={ANY}>Any</option>
            {KINDS.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Body</span>
          <span className="mb-1.5 block text-xs text-muted">Paste the full email as plain text, including the greeting and signature. Remove anything private.</span>
          <textarea dir="auto" rows={14} value={body} maxLength={BODY_MAX} onChange={(e) => setBody(e.target.value)} onBlur={() => setTouched((t) => ({ ...t, body: true }))} aria-invalid={touched.body && !!bodyErr} className={cn(FIELD, "min-h-64 resize-y py-3 text-sm leading-relaxed")} />
          <span className="mt-1 flex justify-between gap-3 text-xs">
            <span role="alert" className="text-coral">{touched.body ? bodyErr : ""}</span>
            <span className="shrink-0 text-muted">{wordCount(body)} words</span>
          </span>
        </label>
      </div>
      <div className="flex flex-col-reverse gap-2 border-t border-line p-4 sm:flex-row sm:justify-end sm:p-5">
        <button type="button" onClick={onClose} className={cn("h-11 rounded-xl border border-line px-5 text-sm font-semibold hover:bg-fg/5", FOCUS)}>Cancel</button>
        <button type="button" onClick={() => void save()} disabled={saving} className={cn("h-11 rounded-xl bg-gold px-6 text-sm font-semibold text-[#071a33] disabled:opacity-50", FOCUS)}>
          {saving ? "Saving…" : "Save template"}
        </button>
      </div>
    </>
  );
}

export function TemplatesPage() {
  const { items } = useAllTemplates();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<string>(ANY);
  const [viewing, setViewing] = useState<LibraryItem | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [deleting, setDeleting] = useState<LibraryItem | null>(null);
  const [busy, setBusy] = useState(false);
  const shown = filterTemplates(items, q, kind);

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await deleteEmailTemplate(deleting.id);
      toast.success(`Deleted "${deleting.title}".`);
      setDeleting(null);
    } catch {
      toast.error("Couldn't delete the template. Try again.");
    }
    setBusy(false);
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold">Email templates</h1>
          <p className="mt-1 max-w-xl text-sm text-muted">Emails that worked. The AI learns their tone and structure, and members can start from them.</p>
        </div>
        <button type="button" onClick={() => setDraft({ title: "", kind: ANY, body: "" })} className={cn("inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-gold px-5 text-sm font-semibold text-[#071a33]", FOCUS)}>
          <Plus aria-hidden className="size-4" /> Add template
        </button>
      </div>

      <TemplateFilters q={q} setQ={setQ} kind={kind} setKind={setKind} />

      {shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line px-6 py-12 text-center">
          <p className="font-display text-lg font-bold">No templates match</p>
          <p className="mt-1 text-sm text-muted">Clear the search or add a template.</p>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((t) => (
            <li key={t.id} className="flex min-w-0 flex-col rounded-2xl border border-line bg-raised p-4">
              <div className="flex flex-wrap items-center gap-2">
                <KindChip kind={t.kind} />
                {t.builtIn && <span className="inline-flex h-6 items-center rounded-full bg-sky/15 px-2.5 text-xs font-semibold text-sky">Built-in</span>}
              </div>
              <h2 dir="auto" className="mt-3 break-words font-display text-lg font-bold leading-snug">{t.title}</h2>
              <p dir="auto" className="mt-2 line-clamp-6 flex-1 whitespace-pre-line break-words text-sm leading-relaxed text-muted">{t.body}</p>
              <p className="mt-3 truncate text-xs text-muted">Added by {t.addedBy || "Unknown"}</p>
              <div className="-mx-1 mt-2 flex flex-wrap gap-0.5 border-t border-line pt-2">
                <button type="button" onClick={() => setViewing(t)} className={ACTION}><Eye aria-hidden className="size-4" /> View<span className="sr-only"> {t.title}</span></button>
                {!t.builtIn && (
                  <button type="button" onClick={() => setDraft({ id: t.id, title: t.title, kind: t.kind, body: t.body })} className={ACTION}><Pencil aria-hidden className="size-4" /> Edit<span className="sr-only"> {t.title}</span></button>
                )}
                <button type="button" onClick={() => setDraft({ title: `${t.title} (copy)`.slice(0, 120), kind: t.kind, body: t.body })} className={ACTION}><Copy aria-hidden className="size-4" /> Duplicate<span className="sr-only"> {t.title}</span></button>
                {!t.builtIn && (
                  <button type="button" onClick={() => setDeleting(t)} className={cn(ACTION, "hover:text-coral")}><Trash2 aria-hidden className="size-4" /> Delete<span className="sr-only"> {t.title}</span></button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal open={!!viewing} onClose={() => setViewing(null)} title={viewing?.title ?? ""} titleId="tpl-view-title" wide>
        {viewing && (
          <div className="flex-1 space-y-3 overflow-y-auto min-h-0 overscroll-contain p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-2">
              <KindChip kind={viewing.kind} />
              {viewing.builtIn && <span className="inline-flex h-6 items-center rounded-full bg-sky/15 px-2.5 text-xs font-semibold text-sky">Built-in</span>}
              <span className="text-xs text-muted">{wordCount(viewing.body)} words</span>
            </div>
            <div dir="auto" className="whitespace-pre-wrap break-words rounded-2xl border border-line bg-bg p-4 text-sm leading-relaxed">{viewing.body}</div>
          </div>
        )}
      </Modal>

      <Editor draft={draft} onClose={() => setDraft(null)} />

      <Modal open={!!deleting} onClose={() => !busy && setDeleting(null)} title={`Delete "${deleting?.title ?? ""}"?`} titleId="tpl-del-title">
        <div className="p-4 sm:p-5">
          <p className="text-sm text-muted">The AI and members will no longer see this template. This can&apos;t be undone.</p>
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setDeleting(null)} disabled={busy} className={cn("h-11 rounded-xl border border-line px-5 text-sm font-semibold hover:bg-fg/5", FOCUS)}>Keep template</button>
            <button type="button" onClick={() => void confirmDelete()} disabled={busy} className={cn("h-11 rounded-xl bg-coral px-5 text-sm font-semibold text-[#071a33] disabled:opacity-50", FOCUS)}>
              {busy ? "Deleting…" : "Delete template"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
