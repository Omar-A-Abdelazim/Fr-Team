"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Search, X } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { BUILT_IN_TEMPLATES, type EmailTemplate } from "@/lib/templates";
import { useEmailTemplates } from "@/lib/firebase/data";
import { cn } from "@/lib/utils";

export const KINDS = ["Fund", "Catering & Materials", "Host", "Courses & Technical"] as const;
export const ANY = "Any";
export const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky";
export const FIELD = "w-full rounded-xl border border-line bg-bg px-3.5 outline-none transition-colors duration-150 focus:border-sky";
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export type LibraryItem = EmailTemplate & { addedBy?: string };

export const wordCount = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

/** Built-in templates first, then the admin library. */
export function useAllTemplates() {
  const library = useEmailTemplates();
  const items = useMemo<LibraryItem[]>(
    () => [
      ...BUILT_IN_TEMPLATES.map((t) => ({ ...t, builtIn: true, addedBy: "IEEE MET" })),
      ...[...library].sort((a, b) => a.title.localeCompare(b.title)).map((t) => ({ ...t, builtIn: false })),
    ],
    [library],
  );
  return { items, libraryCount: library.length };
}

export function filterTemplates(items: LibraryItem[], q: string, kind: string) {
  const s = q.trim().toLowerCase();
  return items.filter((t) => (kind === ANY || t.kind === kind || t.kind === ANY) && (!s || `${t.title} ${t.body}`.toLowerCase().includes(s)));
}

export function Modal({ open, onClose, title, titleId, children, wide }: { open: boolean; onClose: () => void; title: string; titleId: string; children: React.ReactNode; wide?: boolean }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    function onKey(ev: KeyboardEvent) {
      if (ev.key === "Escape") {
        ev.stopPropagation();
        return onClose();
      }
      if (ev.key !== "Tab" || !ref.current) return;
      const items = Array.from(ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!ref.current.contains(active) || (ev.shiftKey && active === first)) {
        ev.preventDefault();
        (ev.shiftKey ? last : first).focus();
      } else if (!ev.shiftKey && active === last) {
        ev.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = overflow;
      prev?.focus?.();
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-center bg-[#071a33]/60 p-3 backdrop-blur-sm sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.97 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className={cn("flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-3xl border border-line bg-raised", wide ? "max-w-2xl" : "max-w-lg")}
          >
            <div className="flex items-start gap-3 border-b border-line p-4 sm:p-5">
              <h2 id={titleId} dir="auto" className="min-w-0 flex-1 break-words font-display text-xl font-bold leading-tight">
                {title}
              </h2>
              <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className={cn("grid size-11 shrink-0 place-items-center rounded-full border border-line hover:bg-fg/5", FOCUS)}>
                <X aria-hidden className="size-5" />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function KindChip({ kind }: { kind: string }) {
  return <span className="inline-flex h-6 items-center rounded-full border border-line px-2.5 text-xs font-semibold text-muted">{kind}</span>;
}

/** Search box + kind select, shared by the page and the picker. */
export function TemplateFilters({ q, setQ, kind, setKind, autoFocus }: { q: string; setQ: (v: string) => void; kind: string; setKind: (v: string) => void; autoFocus?: boolean }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <label className="relative block flex-1">
        <span className="sr-only">Search templates</span>
        <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
        <input type="search" autoFocus={autoFocus} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search templates" className={cn(FIELD, "h-11 pl-10")} />
      </label>
      <label className="block sm:w-56">
        <span className="sr-only">Filter by kind</span>
        <select value={kind} onChange={(e) => setKind(e.target.value)} className={cn(FIELD, "h-11")}>
          <option value={ANY}>All kinds</option>
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
