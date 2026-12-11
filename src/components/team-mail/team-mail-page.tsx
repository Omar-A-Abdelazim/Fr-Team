"use client";

import { Eye, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { MAIL_DEFS, customToDef, findMail, type CustomMail, type MailContent, type MailDef, type MailRecipient } from "@/lib/team-mail";
import { EditMail } from "./edit-mail";
import { MailPreview, Sheet, mailApi } from "./mail-ui";
import { NewMail } from "./new-mail";
import { SentScene } from "./sent-scene";
import { SendMail } from "./send-mail";

type Me = { name: string; role: string; position: string };
type Log = { id: string; kind: string; senderName: string; count: number; failed: number; at: string };
type Saved = { overrides: Partial<Record<string, MailContent>>; custom: CustomMail[] };
type Data = Saved & { logs: Log[]; people: MailRecipient[]; me: Me };

const TONE_DOT = { info: "bg-sky", warn: "bg-amber", urgent: "bg-coral" } as const;

function when(iso: string) {
  const t = Date.parse(iso);
  if (!t) return "";
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(t);
}

export function TeamMailPage() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<{ def: MailDef; mode: "preview" | "edit" | "send" } | null>(null);
  const [adding, setAdding] = useState(false);
  const [opening, setOpening] = useState("");
  const [askDelete, setAskDelete] = useState("");
  const [scene, setScene] = useState<{ kind: string; line: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await mailApi<Data>("/api/team-mail"));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load team mails.");
    }
  }, []);
  useEffect(() => {
    mailApi<Data>("/api/team-mail")
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load team mails."));
  }, []);

  const content = (d: MailDef) => data?.overrides[d.id] ?? d.defaults;
  const defs = [...MAIL_DEFS, ...(data?.custom ?? []).map(customToDef)];

  /** Refreshes the counts (who logged, who scheduled) right before sending, so the list is never stale. */
  async function openSend(d: MailDef) {
    setOpening(d.id);
    try {
      setData(await mailApi<Data>("/api/team-mail"));
    } catch {
      // keep what we have
    }
    setOpening("");
    setOpen({ def: d, mode: "send" });
  }

  async function remove(d: MailDef) {
    try {
      const r = await mailApi<Saved>("/api/team-mail", { method: "PUT", body: JSON.stringify({ action: "delete", id: d.id }) });
      setData((x) => (x ? { ...x, ...r } : x));
      toast.success(`Deleted "${d.title}"`);
    } catch (e) {
      toast.error("Couldn't delete", { description: e instanceof Error ? e.message : "Try again in a moment." });
    }
    setAskDelete("");
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold">Team mails</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Ready-made emails for the team. Each one has fixed wording you can edit, and you fill in only what changes (deadline, time) when you send. They look right on light and dark phones.
          </p>
        </div>
        <button type="button" disabled={!data} onClick={() => setAdding(true)} className="inline-flex h-10 pointer-coarse:h-11 items-center gap-2 self-start rounded-full bg-sky px-4 text-sm font-semibold text-[#071a33] disabled:opacity-40 sm:self-auto">
          <Plus className="size-4" aria-hidden />
          Add new mail
        </button>
      </header>

      {error && (
        <p role="alert" className="rounded-2xl border border-coral/40 bg-coral/10 p-4 text-sm">
          {error} <button onClick={() => void load()} className="font-semibold underline">Try again</button>
        </p>
      )}

      <section aria-label="Emails" className="grid gap-3 md:grid-cols-2">
        {defs.map((d) => {
          const edited = !d.custom && !!data?.overrides[d.id];
          return (
            <article key={d.id} className="flex flex-col rounded-3xl border border-line bg-raised p-5">
              <div className="flex items-start gap-3">
                <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-2xl bg-fg/[0.06] text-xl">{d.emoji}</span>
                <div className="min-w-0">
                  <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
                    <span aria-hidden className={`size-2 rounded-full ${TONE_DOT[d.tone]}`} />
                    {d.title}
                    {d.custom && <span className="rounded-full bg-sky/15 px-2 py-0.5 text-[11px] font-medium text-sky">Added by us</span>}
                    {edited && <span className="rounded-full bg-fg/[0.08] px-2 py-0.5 text-[11px] font-medium text-muted">Edited</span>}
                  </h2>
                  <p className="mt-0.5 text-sm text-muted">{d.blurb}</p>
                </div>
              </div>
              <p className="mt-3 text-sm">
                <span className="text-muted">Goes to: </span>
                {d.goesTo}
              </p>
              <div className="mt-4 flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={!data || !!opening}
                  onClick={() => void openSend(d)}
                  className="inline-flex h-10 pointer-coarse:h-11 items-center gap-2 rounded-full bg-sky px-4 text-sm font-semibold text-[#071a33] disabled:opacity-40"
                >
                  <Send className="size-4" aria-hidden />
                  {opening === d.id ? "Getting the team…" : "Send"}
                </button>
                <button type="button" disabled={!data} onClick={() => setOpen({ def: d, mode: "edit" })} aria-label={`Edit ${d.title}`} title="Edit the wording" className="grid size-10 pointer-coarse:size-11 place-items-center rounded-full border border-line hover:bg-fg/5 disabled:opacity-40">
                  <Pencil className="size-4" aria-hidden />
                </button>
                <button type="button" disabled={!data} onClick={() => setOpen({ def: d, mode: "preview" })} aria-label={`Preview ${d.title}`} title="Preview" className="grid size-10 pointer-coarse:size-11 place-items-center rounded-full border border-line hover:bg-fg/5 disabled:opacity-40">
                  <Eye className="size-4" aria-hidden />
                </button>
                {d.custom &&
                  (askDelete === d.id ? (
                    <span className="inline-flex items-center gap-1.5">
                      <button type="button" onClick={() => void remove(d)} className="h-10 pointer-coarse:h-11 rounded-full bg-coral px-4 text-sm font-semibold text-[#071a33]">Yes, delete</button>
                      <button type="button" onClick={() => setAskDelete("")} className="h-10 pointer-coarse:h-11 rounded-full border border-line px-3 text-sm font-semibold hover:bg-fg/5">Keep</button>
                    </span>
                  ) : (
                    <button type="button" onClick={() => setAskDelete(d.id)} aria-label={`Delete ${d.title}`} className="grid size-10 pointer-coarse:size-11 place-items-center rounded-full border border-line text-muted hover:bg-fg/5 hover:text-coral">
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  ))}
              </div>
            </article>
          );
        })}
      </section>

      <section aria-labelledby="recent-h" className="rounded-3xl border border-line bg-raised">
        <h2 id="recent-h" className="border-b border-line px-5 py-4 font-display text-lg font-semibold">Recent sends</h2>
        {!data ? (
          <p className="p-5 text-sm text-muted">Loading…</p>
        ) : data.logs.length === 0 ? (
          <p className="p-5 text-sm text-muted">Nothing sent yet. Pick an email above and press Send.</p>
        ) : (
          <ul className="divide-y divide-line">
            {data.logs.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                <span>
                  <b className="font-semibold">{findMail(l.kind, data.custom)?.title ?? l.kind}</b>
                  <span className="text-muted"> sent by {l.senderName}</span>
                </span>
                <span className="text-muted">
                  {l.count} {l.count === 1 ? "person" : "people"}
                  {l.failed > 0 && <span className="text-coral"> · {l.failed} failed</span>} · {when(l.at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {data && open?.mode === "preview" && (
        <Sheet title={open.def.title} subtitle="This is how it looks with sample details." onClose={() => setOpen(null)}>
          <div className="mx-auto max-w-md p-5">
            <MailPreview def={open.def} content={content(open.def)} fields={{}} focus="collect" me={data.me} people={data.people} />
          </div>
        </Sheet>
      )}
      {data && open?.mode === "edit" && (
        <EditMail
          def={open.def}
          content={content(open.def)}
          edited={!!data.overrides[open.def.id]}
          me={data.me}
          all={data.people}
          onClose={() => setOpen(null)}
          onSaved={(saved) => {
            setData({ ...data, ...saved });
            setOpen(null);
            toast.success("Email saved. Everyone sees the new wording.");
          }}
        />
      )}
      {data && open?.mode === "send" && (
        <SendMail
          def={open.def}
          content={content(open.def)}
          me={data.me}
          all={data.people}
          onClose={() => setOpen(null)}
          onSent={(r) => {
            setOpen(null);
            setScene(r);
            void load();
          }}
        />
      )}
      {scene && <SentScene kind={scene.kind} line={scene.line} onDone={() => setScene(null)} />}
      {data && adding && (
        <NewMail
          me={data.me}
          all={data.people}
          onClose={() => setAdding(false)}
          onCreated={(saved) => {
            setData({ ...data, ...saved });
            setAdding(false);
            toast.success("New email added. It's in the list now.");
          }}
        />
      )}
    </div>
  );
}
