"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useState } from "react";
import { StatusBadge } from "@/components/app/shell";
import { STATUS_META, TYPE_COLOR } from "@/lib/constants";
import { DUPLICATE_FIELD_LABEL } from "@/lib/duplicates";
import { typeLabel } from "@/lib/scoring";
import type { DuplicateField, PartnerType, SponsorStatus } from "@/types";
import { cn } from "@/lib/utils";

const EASE = [0.16, 1, 0.3, 1] as const;

export type CompareEntry = {
  id?: string;
  ownerId?: string;
  name: string;
  partnerType: PartnerType;
  ownerName: string;
  status: SponsorStatus;
  email: string;
  phone: string;
  website: string;
  facebook: string;
  instagram: string;
  linkedin: string;
  description: string;
};

export type CompareMatch = {
  existing: CompareEntry | null;
  existingLabel?: string;
  matchedOn: DuplicateField[];
};

type Props = {
  open: boolean;
  title?: string;
  subtitle?: string;
  candidate: CompareEntry | null;
  matches: CompareMatch[];
  busy?: boolean;
  onClose: () => void;
  /** Member flow */
  onSameCompany?: (activeMatch: CompareMatch) => void;
  /** What "same company" does for the match on screen: button text and one line under it. */
  sameCompanyInfo?: (activeMatch: CompareMatch) => { label: string; hint: string };
  onDifferentCompany?: (activeMatch: CompareMatch) => void;
  /** Admin flow */
  onConfirmDifferent?: () => void;
  onMarkDuplicate?: () => void;
  /** Admin: same company found again, points minus one */
  onSameMinusOne?: () => void;
};

const CONTACT_ROWS: { key: DuplicateField; label: string }[] = [
  { key: "email", label: "Email" },
  { key: "phone", label: "Phone" },
  { key: "website", label: "Website" },
  { key: "facebook", label: "Facebook" },
  { key: "instagram", label: "Instagram" },
  { key: "linkedin", label: "LinkedIn" },
];

function EntryColumn({
  heading,
  entry,
  matchedOn,
  accent,
}: {
  heading: string;
  entry: CompareEntry | null;
  matchedOn: Set<DuplicateField>;
  accent: "new" | "existing";
}) {
  if (!entry) {
    return (
      <div className="flex flex-col justify-center rounded-2xl border border-dashed border-line bg-bg/60 p-5 text-center">
        <p className="text-xs font-semibold text-muted">{heading}</p>
        <p className="mt-2 font-medium">Original entry was removed</p>
        <p className="mt-1 text-xs text-muted">The sponsor this matched against no longer exists in the database.</p>
      </div>
    );
  }

  const meta = STATUS_META[entry.status];
  const color = TYPE_COLOR[entry.partnerType];

  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-2xl border bg-bg/70 p-4",
        accent === "new" ? "border-amber/40" : "border-line",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-muted">{heading}</span>
        <StatusBadge label={meta.label} color={meta.color} ink={meta.ink} />
      </div>

      <div>
        <h3 dir="auto" className="font-display text-lg font-bold leading-snug break-words">
          {entry.name || "Untitled"}
        </h3>
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">
          <span
            className="rounded-full px-2.5 py-0.5 font-semibold text-[#071a33]"
            style={{ background: color }}
          >
            {typeLabel(entry.partnerType)}
          </span>
          <span>Owner: {entry.ownerName}</span>
        </div>
      </div>

      <dl className="space-y-1.5 text-sm">
        {CONTACT_ROWS.map((row) => {
          const val = entry[row.key];
          const hit = matchedOn.has(row.key);
          return (
            <div
              key={row.key}
              className={cn(
                "flex items-start justify-between gap-2 rounded-xl border px-3 py-2",
                hit ? "border-amber/60 bg-amber/15" : "border-line/70 bg-raised/60",
              )}
            >
              <dt className="shrink-0 text-xs font-medium text-muted">
                {row.label}
                {hit && (
                  <span className="ml-1.5 rounded-full bg-amber px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#071a33]">
                    Match
                  </span>
                )}
              </dt>
              <dd dir="auto" className={cn("min-w-0 break-all text-right text-xs sm:text-sm", val ? "text-fg" : "text-muted")}>
                {val || "—"}
              </dd>
            </div>
          );
        })}
      </dl>

      <div className="rounded-xl border border-line/70 bg-raised/60 p-3">
        <p className="text-xs font-medium text-muted">Notes</p>
        <p dir="auto" className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-fg/90">
          {entry.description || "No notes added."}
        </p>
      </div>
    </div>
  );
}

export function DuplicateCompareDialog({
  open,
  title = "This might be the same company",
  subtitle,
  candidate,
  matches,
  busy = false,
  onClose,
  onSameCompany,
  sameCompanyInfo,
  onDifferentCompany,
  onConfirmDifferent,
  onMarkDuplicate,
  onSameMinusOne,
}: Props) {
  const reduce = !!useReducedMotion();
  const [page, setPage] = useState(0);
  const idx = Math.min(page, Math.max(0, matches.length - 1));
  const active = matches[idx] ?? null;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, busy, onClose]);

  const matchedSet = new Set(active?.matchedOn ?? []);
  const matchedSummary = active?.matchedOn.length
    ? `Matched on: ${active.matchedOn.map((f) => DUPLICATE_FIELD_LABEL[f]).join(", ")}`
    : undefined;

  return (
    <AnimatePresence>
      {open && candidate && active && (
        <motion.div
          className="fixed inset-0 z-[60] grid place-items-center bg-[#071a33]/70 p-3 backdrop-blur-sm sm:p-6"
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
            aria-labelledby="dup-compare-title"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: reduce ? 0 : 8 }}
            transition={{ duration: 0.22, ease: EASE }}
            className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-line bg-raised shadow-2xl"
          >
            <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-amber/15 text-amber">
                  <AlertTriangle className="size-5" aria-hidden />
                </span>
                <div>
                  <h2 id="dup-compare-title" className="font-display text-lg font-bold sm:text-xl">
                    {title}
                  </h2>
                  <p className="mt-0.5 text-xs text-muted sm:text-sm">
                    {subtitle ?? matchedSummary ?? "Compare the contact details below before deciding."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                aria-label="Close comparison"
                className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-fg/5 hover:text-fg disabled:opacity-40"
              >
                <X className="size-4" aria-hidden />
              </button>
            </header>

            {matches.length > 1 && (
              <div className="flex items-center justify-between gap-2 border-b border-line bg-bg/50 px-5 py-2.5 text-xs sm:px-6">
                <span className="font-medium text-muted">
                  Match {idx + 1} of {matches.length}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    aria-label="Previous matching sponsor"
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-line px-3 font-medium hover:bg-fg/5 disabled:opacity-40"
                  >
                    <ChevronLeft className="size-3.5" aria-hidden />
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={idx >= matches.length - 1}
                    onClick={() => setPage((p) => Math.min(matches.length - 1, p + 1))}
                    aria-label="Next matching sponsor"
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-line px-3 font-medium hover:bg-fg/5 disabled:opacity-40"
                  >
                    Next
                    <ChevronRight className="size-3.5" aria-hidden />
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto min-h-0 overscroll-contain p-4 sm:p-6">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <EntryColumn heading="New entry" entry={candidate} matchedOn={matchedSet} accent="new" />
                <EntryColumn
                  heading={active.existingLabel ?? "Existing entry"}
                  entry={active.existing}
                  matchedOn={matchedSet}
                  accent="existing"
                />
              </div>
            </div>

            {onSameCompany && sameCompanyInfo && (
              <p className="border-t border-line px-5 pt-3 text-sm text-muted sm:px-6">{sameCompanyInfo(active).hint}</p>
            )}
            <footer className="flex flex-col-reverse gap-2.5 border-t border-line px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
              {onSameCompany && onDifferentCompany && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onSameCompany(active)}
                    className="h-11 rounded-xl bg-sky px-4 text-sm font-semibold text-[#071a33] hover:brightness-105 disabled:opacity-40"
                  >
                    {busy ? "Saving…" : sameCompanyInfo ? sameCompanyInfo(active).label : "It's the same company"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onDifferentCompany(active)}
                    className="h-11 rounded-xl border border-amber/60 px-5 text-sm font-semibold hover:bg-amber/15 disabled:opacity-40"
                  >
                    They&apos;re different companies
                  </button>
                </>
              )}
              {onConfirmDifferent && onMarkDuplicate && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onMarkDuplicate}
                    className="h-11 rounded-xl border border-coral/50 bg-coral/15 px-4 text-sm font-semibold text-coral hover:bg-coral hover:text-[#071a33] disabled:opacity-40"
                  >
                    Repeat: remove, -1 pt
                  </button>
                  {onSameMinusOne && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={onSameMinusOne}
                      className="h-11 rounded-xl border border-amber/50 bg-amber/15 px-4 text-sm font-semibold hover:bg-amber hover:text-[#071a33] disabled:opacity-40"
                    >
                      Same: points -1
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onConfirmDifferent}
                    className="h-11 rounded-xl bg-mint px-5 text-sm font-semibold text-[#071a33] hover:brightness-105 disabled:opacity-40"
                  >
                    {busy ? "Saving…" : "Different: full points"}
                  </button>
                </>
              )}
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
