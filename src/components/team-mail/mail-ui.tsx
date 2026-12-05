"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Moon, Sun, X } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { auth } from "@/lib/firebase/client";
import { useScrollLock } from "@/lib/use-scroll-lock";
import {
  TEAM_ADMINS,
  mailVars,
  renderTeamMail,
  type Focus,
  type MailContent,
  type MailDef,
  type MailRecipient,
  type SupportPerson,
} from "@/lib/team-mail";

export async function mailApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error("Sign in again to continue.");
  const res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(init.headers ?? {}) } });
  const j = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(j.error ?? `Request failed (${res.status})`);
  return j;
}

/** Centered panel on large screens, full screen on phones. The body scrolls, the header and footer stay. */
export function Sheet({ title, subtitle, onClose, footer, children, busy }: { title: string; subtitle?: string; onClose: () => void; footer?: ReactNode; children: ReactNode; busy?: boolean }) {
  const reduce = !!useReducedMotion();
  useScrollLock(true);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, busy]);
  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-[70] flex items-stretch justify-center bg-[#071a33]/70 backdrop-blur-sm sm:items-center sm:p-4"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget && !busy) onClose();
        }}
      >
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="flex h-dvh w-full max-w-5xl flex-col overflow-hidden border-line bg-raised sm:h-auto sm:max-h-[92dvh] sm:rounded-3xl sm:border sm:shadow-2xl"
        >
          <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <h2 className="font-display text-xl font-bold">{title}</h2>
              {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
            </div>
            <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-fg/5 disabled:opacity-40">
              <X className="size-5" aria-hidden />
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
          {footer && <footer className="border-t border-line px-5 py-3.5">{footer}</footer>}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

export function supportPreview(me: { name: string; position: string; role: string }): SupportPerson[] {
  const mine = me.name || "You";
  return [{ name: mine, role: me.position || (me.role === "hr" ? "HR" : "FR Team") }, ...TEAM_ADMINS.map((a) => ({ name: a.name, role: a.fallbackPosition })).filter((a) => a.name !== mine)];
}

/** The email exactly as it will arrive, in an iframe, with a light/dark switch. */
export function MailPreview({
  def,
  content,
  fields,
  focus,
  note = "",
  me,
  recipient,
}: {
  def: MailDef;
  content: MailContent;
  fields: Record<string, string>;
  focus: Focus;
  note?: string;
  me: { name: string; position: string; role: string };
  recipient?: Pick<MailRecipient, "name" | "logged" | "scheduled">;
}) {
  const [mode, setMode] = useState<"light" | "dark">("light");
  const html = useMemo(() => {
    const sample = recipient ?? { name: "Sara Ahmed", logged: 12, scheduled: 0 };
    // blank fields show their hint, so the preview never looks empty
    const f = Object.fromEntries(def.fields.map((x) => [x.key, fields[x.key]?.trim() || x.placeholder || ""]));
    const sender = me.name || "the FR team";
    return renderTeamMail({
      def,
      content,
      vars: mailVars({ fields: f, focus, recipient: sample, sender }),
      fields: f,
      focus,
      recipientName: sample.name,
      note,
      site: typeof window === "undefined" ? "" : window.location.origin,
      support: supportPreview(me),
      sender,
      mode,
    }).html;
  }, [def, content, fields, focus, note, me, recipient, mode]);

  return (
    <div className="flex h-full flex-col">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-medium text-muted">Preview</span>
        <div role="group" aria-label="Preview theme" className="inline-flex rounded-full border border-line p-0.5 text-xs font-semibold">
          {(["light", "dark"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              aria-pressed={mode === m}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 ${mode === m ? "bg-sky text-[#071a33]" : "text-muted hover:text-fg"}`}
            >
              {m === "light" ? <Sun className="size-3.5" aria-hidden /> : <Moon className="size-3.5" aria-hidden />}
              {m === "light" ? "Light" : "Dark"}
            </button>
          ))}
        </div>
      </div>
      <iframe title="Email preview" srcDoc={html} sandbox="" className="h-[560px] w-full flex-1 rounded-2xl border border-line bg-white" />
    </div>
  );
}
