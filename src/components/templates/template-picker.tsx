"use client";

import { useState } from "react";
import { ANY, FOCUS, KindChip, Modal, TemplateFilters, filterTemplates, useAllTemplates, type LibraryItem } from "@/components/templates/shared";
import { cn } from "@/lib/utils";

/** Modal list of saved templates for the composer's reference slots. */
export function TemplatePicker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (t: LibraryItem) => void }) {
  const { items } = useAllTemplates();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<string>(ANY);
  const shown = filterTemplates(items, q, kind);

  return (
    <Modal open={open} onClose={onClose} title="Use a saved template" titleId="picker-title" wide>
      <div className="space-y-3 border-b border-line p-4 sm:p-5">
        <TemplateFilters q={q} setQ={setQ} kind={kind} setKind={setKind} autoFocus />
      </div>
      <ul className="flex-1 space-y-2 overflow-y-auto min-h-0 overscroll-contain p-4 sm:p-5">
        {shown.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              onClick={() => onPick(t)}
              className={cn("block w-full rounded-2xl border border-line bg-bg p-4 text-left transition-colors duration-150 hover:border-sky", FOCUS)}
            >
              <span className="flex flex-wrap items-center gap-2">
                <span dir="auto" className="min-w-0 break-words text-sm font-semibold">{t.title}</span>
                <KindChip kind={t.kind} />
                {t.builtIn && <span className="inline-flex h-6 items-center rounded-full bg-sky/15 px-2.5 text-xs font-semibold text-sky">Built-in</span>}
              </span>
              <span dir="auto" className="mt-1.5 line-clamp-3 block whitespace-pre-line break-words text-xs leading-relaxed text-muted">{t.body}</span>
            </button>
          </li>
        ))}
        {shown.length === 0 && (
          <li className="rounded-2xl border border-dashed border-line px-6 py-10 text-center text-sm text-muted">
            No templates match. Clear the search or pick another kind.
          </li>
        )}
      </ul>
    </Modal>
  );
}
