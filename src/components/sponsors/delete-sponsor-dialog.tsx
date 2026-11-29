"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Trash2 } from "lucide-react";
import { useEffect } from "react";
import { scoreOf } from "@/lib/scoring";
import type { Sponsor } from "@/types";

const EASE = [0.16, 1, 0.3, 1] as const;

export function DeleteSponsorDialog({
  sponsor,
  busy = false,
  onCancel,
  onConfirm,
}: {
  sponsor: Sponsor | null;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const reduce = !!useReducedMotion();

  useEffect(() => {
    if (!sponsor) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [sponsor, busy, onCancel]);

  const pts = sponsor ? scoreOf(sponsor).total : 0;

  return (
    <AnimatePresence>
      {sponsor && (
        <motion.div
          className="fixed inset-0 z-[70] grid place-items-center bg-[#071a33]/70 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget && !busy) onCancel();
          }}
        >
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-sponsor-title"
            aria-describedby="delete-sponsor-desc"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: reduce ? 0 : 8 }}
            transition={{ duration: 0.2, ease: EASE }}
            className="w-full max-w-md rounded-3xl border border-line bg-raised p-6 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-coral/15 text-coral">
                <Trash2 className="size-5" aria-hidden />
              </span>
              <div>
                <h2 id="delete-sponsor-title" className="font-display text-lg font-bold">
                  Delete {sponsor.name}?
                </h2>
                <p id="delete-sponsor-desc" className="mt-1.5 text-sm text-muted">
                  {sponsor.ownerName} loses the points from it{pts > 0 ? ` (${pts} pts)` : ""}. This can&apos;t be undone.
                </p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={onCancel}
                className="h-11 rounded-xl border border-line px-4 text-sm font-semibold hover:bg-fg/5 disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onConfirm}
                className="h-11 rounded-xl bg-coral px-5 text-sm font-semibold text-[#071a33] hover:brightness-110 disabled:opacity-40"
              >
                {busy ? "Deleting…" : "Delete sponsor"}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
