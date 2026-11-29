"use client";

import { Eye, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { Avatar } from "@/components/admin/avatar";
import { StatusBadge } from "@/components/app/shell";
import { ContactIcons } from "@/components/all-sponsors/contact-icons";
import { hasResearch } from "@/components/all-sponsors/filters";
import { formatExact, formatRelative } from "@/components/sent/meta";
import { REFUSAL_LABELS, STATUS_META, TYPE_COLOR } from "@/lib/constants";
import { formatScoreBreakdown, scoreOf, typeLabel } from "@/lib/scoring";
import type { Member, Sponsor } from "@/types";
import { cn } from "@/lib/utils";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky";
const TH = "border-b border-r border-line px-3 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-muted last:border-r-0";
const TD = "h-12 border-b border-r border-line px-3 align-middle last:border-r-0";

export type RowHandlers = {
  selected: Set<string>;
  onToggle: (id: string) => void;
  onOpen: (s: Sponsor) => void;
  onEdit: (s: Sponsor) => void;
  onDelete: (s: Sponsor) => void;
};

function Check({ checked, onChange, label, indeterminate }: { checked: boolean; onChange: () => void; label: string; indeterminate?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = !!indeterminate;
  }, [indeterminate]);
  return (
    <label className="grid size-11 cursor-pointer place-items-center">
      <input ref={ref} type="checkbox" checked={checked} onChange={onChange} aria-label={label} className={cn("size-4 cursor-pointer accent-[var(--sky)]", FOCUS)} />
    </label>
  );
}

function Company({ s }: { s: Sponsor }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-xl font-display text-sm font-bold text-[#071a33]" style={{ background: TYPE_COLOR[s.partnerType] }}>
        {(s.name.trim()[0] ?? "?").toUpperCase()}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-semibold" dir="auto" title={s.name}>{s.name}</span>
        <span className="block truncate text-xs font-normal text-muted">{typeLabel(s.partnerType)}</span>
      </span>
    </div>
  );
}

function MemberLink({ s, member }: { s: Sponsor; member?: Member }) {
  const name = member?.name ?? s.ownerName;
  return (
    <Link href={`/admin/members/${s.ownerId}`} className={cn("inline-flex min-h-8 max-w-full items-center gap-2 rounded-full pr-1 text-sm hover:text-sky hover:underline", FOCUS)} title={`Open ${name}'s profile`}>
      {member ? <Avatar member={member} size={24} /> : <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-fg/10 text-xs font-bold">{(name[0] ?? "?").toUpperCase()}</span>}
      <span className="truncate" dir="auto">{name}</span>
    </Link>
  );
}

function Research({ s }: { s: Sponsor }) {
  const ready = hasResearch(s);
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold" style={{ color: ready ? "var(--mint)" : "var(--amber)" }}>
      <span aria-hidden className="size-2 rounded-full" style={{ background: "currentColor" }} />
      {ready ? "Ready" : "Pending"}
    </span>
  );
}

function Points({ s }: { s: Sponsor }) {
  const sc = scoreOf(s);
  return (
    <span title={formatScoreBreakdown(sc)} className={cn("tabular-nums", sc.total > 0 ? "font-semibold text-gold" : "text-muted")}>
      {sc.total}
    </span>
  );
}

function Updated({ s }: { s: Sponsor }) {
  return (
    <time dateTime={s.updatedAt} title={formatExact(s.updatedAt)} className="text-muted">
      {formatRelative(s.updatedAt)}
    </time>
  );
}

function Actions({ s, h }: { s: Sponsor; h: RowHandlers }) {
  const b = cn("grid size-9 place-items-center rounded-full text-muted transition-colors duration-150", FOCUS);
  return (
    <div className="flex items-center">
      <button type="button" onClick={() => h.onOpen(s)} aria-label={`Open ${s.name}`} title="Open details" className={cn(b, "hover:bg-fg/10 hover:text-fg")}>
        <Eye aria-hidden className="size-4" />
      </button>
      <button type="button" onClick={() => h.onEdit(s)} aria-label={`Edit ${s.name}`} title="Edit sponsor" className={cn(b, "hover:bg-fg/10 hover:text-fg")}>
        <Pencil aria-hidden className="size-4" />
      </button>
      <button type="button" onClick={() => h.onDelete(s)} aria-label={`Delete ${s.name}`} title="Delete sponsor" className={cn(b, "hover:bg-coral/15 hover:text-coral")}>
        <Trash2 aria-hidden className="size-4" />
      </button>
    </div>
  );
}

export function SponsorTable({ rows, members, h }: { rows: Sponsor[]; members: Map<string, Member>; h: RowHandlers }) {
  const all = rows.length > 0 && rows.every((s) => h.selected.has(s.id));
  const some = rows.some((s) => h.selected.has(s.id));
  const toggleAll = () => {
    for (const s of rows) if (all ? h.selected.has(s.id) : !h.selected.has(s.id)) h.onToggle(s.id);
  };
  return (
    <>
      <div className="hidden max-h-[70vh] overflow-auto rounded-2xl border border-line bg-raised md:block">
        <table className="w-full min-w-[1280px] border-separate border-spacing-0 text-sm">
          <thead className="sticky top-0 z-10 bg-raised">
            <tr>
              <th scope="col" className={cn(TH, "w-12 px-0")}>
                <Check checked={all} indeterminate={some && !all} onChange={toggleAll} label="Select all shown sponsors" />
              </th>
              {["Company", "Member", "Status", "Refusal reason", "Pain point", "Contact", "Points", "Research", "Updated", "Actions"].map((x) => (
                <th key={x} scope="col" className={TH}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((s, i) => {
              const m = STATUS_META[s.status];
              const sel = h.selected.has(s.id);
              return (
                <tr key={s.id} className={cn("transition-colors duration-150 hover:bg-sky/10", sel ? "bg-sky/10" : i % 2 === 1 && "bg-fg/[0.03]")}>
                  <td className={cn(TD, "w-12 px-0")}>
                    <Check checked={sel} onChange={() => h.onToggle(s.id)} label={`Select ${s.name}`} />
                  </td>
                  <th scope="row" className={cn(TD, "w-64 max-w-64 text-left")}><Company s={s} /></th>
                  <td className={cn(TD, "max-w-44")}><MemberLink s={s} member={members.get(s.ownerId)} /></td>
                  <td className={TD}><StatusBadge label={m.label} color={m.color} ink={m.ink} /></td>
                  <td className={cn(TD, "whitespace-nowrap")}>
                    {s.status === "refused" && s.refusal?.category ? <span className="text-coral">{REFUSAL_LABELS[s.refusal.category]}</span> : <span className="text-muted">—</span>}
                  </td>
                  <td className={cn(TD, "max-w-60 text-muted")}>
                    <span className="block truncate" dir="auto" title={s.painPoint}>{s.painPoint || "—"}</span>
                  </td>
                  <td className={TD}><ContactIcons s={s} /></td>
                  <td className={cn(TD, "whitespace-nowrap")}><Points s={s} /></td>
                  <td className={cn(TD, "whitespace-nowrap")}><Research s={s} /></td>
                  <td className={cn(TD, "whitespace-nowrap")}><Updated s={s} /></td>
                  <td className={cn(TD, "whitespace-nowrap")}><Actions s={s} h={h} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul className="space-y-2.5 md:hidden">
        <li className="flex items-center rounded-2xl border border-line bg-raised pr-3">
          <Check checked={all} indeterminate={some && !all} onChange={toggleAll} label="Select all shown sponsors" />
          <span className="text-sm text-muted">Select all shown</span>
        </li>
        {rows.map((s) => {
          const m = STATUS_META[s.status];
          const sel = h.selected.has(s.id);
          return (
            <li key={s.id} className={cn("rounded-2xl border bg-raised p-3", sel ? "border-sky" : "border-line")}>
              <div className="flex items-start gap-1">
                <Check checked={sel} onChange={() => h.onToggle(s.id)} label={`Select ${s.name}`} />
                <div className="min-w-0 flex-1 pt-1.5"><Company s={s} /></div>
                <StatusBadge label={m.label} color={m.color} ink={m.ink} />
              </div>
              <div className="mt-2 space-y-2 pl-11">
                <MemberLink s={s} member={members.get(s.ownerId)} />
                {s.status === "refused" && s.refusal?.category && <p className="text-sm text-coral">{REFUSAL_LABELS[s.refusal.category]}</p>}
                {s.painPoint && <p className="line-clamp-2 text-sm text-muted" dir="auto">{s.painPoint}</p>}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <Points s={s} /> <span className="text-muted">pts</span>
                  <Research s={s} />
                  <Updated s={s} />
                </div>
                <div className="-ml-1 flex flex-wrap items-center justify-between gap-1">
                  <ContactIcons s={s} />
                  <Actions s={s} h={h} />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
