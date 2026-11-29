"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Download, Search, Trash2, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { BulkDeleteDialog } from "@/components/all-sponsors/confirm-dialog";
import { AGREED, SAID_NO, WAITING, applyFilters, isDupe, SORTS, toCsv, type Filters, type Research, type Sort } from "@/components/all-sponsors/filters";
import { SponsorTable } from "@/components/all-sponsors/sponsor-table";
import { EditSponsor } from "@/components/member/add-sponsor";
import { CountUp } from "@/components/motion/count-up";
import { EmailPanel } from "@/components/sent/email-panel";
import { DeleteSponsorDialog } from "@/components/sponsors/delete-sponsor-dialog";
import { buildRows } from "@/components/tables/emails-table";
import { REFUSAL_LABELS, STATUSES, STATUS_META } from "@/lib/constants";
import { useAuth } from "@/lib/firebase/auth-context";
import { adminDeleteSponsor, adminUpdateSponsor, linkEmails, useMembers, useMyEmails, useSponsors } from "@/lib/firebase/data";
import { GROUP_LABEL, PARTNER_GROUPS, scoreOf, typeLabel, type PointGroup } from "@/lib/scoring";
import type { Member, Sponsor, SponsorStatus } from "@/types";
import { cn } from "@/lib/utils";

const EASE = [0.16, 1, 0.3, 1] as const;
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky";
const SELECT = cn("h-11 w-full cursor-pointer appearance-none rounded-full border border-line bg-raised pl-4 pr-9 text-sm font-medium", FOCUS);

function parse(sp: URLSearchParams): Filters {
  const status = (sp.get("status") ?? "").split(",").filter((x): x is SponsorStatus => (STATUSES as string[]).includes(x));
  const type = sp.get("type") ?? "";
  const research = sp.get("research");
  const sort = sp.get("sort");
  return {
    q: sp.get("q") ?? "",
    member: sp.get("member") ?? "",
    type: (PARTNER_GROUPS as string[]).includes(type) ? (type as PointGroup) : "",
    status,
    research: research === "ready" || research === "pending" ? research : "all",
    dupes: sp.get("dupes") === "1",
    sort: SORTS.some((x) => x.key === sort) ? (sort as Sort) : "updated",
  };
}

function serialize(f: Filters) {
  const p = new URLSearchParams();
  if (f.q.trim()) p.set("q", f.q.trim());
  if (f.member) p.set("member", f.member);
  if (f.type) p.set("type", f.type);
  if (f.status.length) p.set("status", f.status.join(","));
  if (f.research !== "all") p.set("research", f.research);
  if (f.dupes) p.set("dupes", "1");
  if (f.sort !== "updated") p.set("sort", f.sort);
  return p.toString();
}

const same = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

function Tile({ label, value, color, active, onClick }: { label: string; value: number; color: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn("rounded-2xl border bg-raised px-3 py-3 text-left transition-colors duration-150 hover:border-sky/60 sm:px-4", active ? "border-sky" : "border-line", FOCUS)}
    >
      <span className="block font-display text-2xl font-extrabold leading-none sm:text-3xl" style={{ color }}>
        <CountUp to={value} duration={0.9} />
      </span>
      <span className="mt-1.5 block truncate text-xs font-medium text-muted sm:text-sm">{label}</span>
    </button>
  );
}

function Chevron() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-muted">
      <path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <label className="relative block min-w-0">
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted">{label}</span>
      <span className="relative block">
        <select value={value} onChange={(e) => onChange(e.target.value)} className={SELECT}>
          {children}
        </select>
        <Chevron />
      </span>
    </label>
  );
}

export function AllSponsorsFallback() {
  return (
    <div className="mx-auto max-w-7xl space-y-6" aria-busy="true">
      <div className="h-24 animate-pulse rounded-3xl bg-raised" />
      <div className="h-64 animate-pulse rounded-3xl bg-raised" />
    </div>
  );
}

export function AllSponsorsPage() {
  const reduce = useReducedMotion();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { profile } = useAuth();
  const members = useMembers();
  const { sponsors, loading, error } = useSponsors();
  const filters = useMemo(() => parse(new URLSearchParams(params.toString())), [params]);

  const setFilters = useCallback(
    (patch: Partial<Filters>) => {
      const qs = serialize({ ...filters, ...patch });
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [filters, pathname, router],
  );

  // search box: local state, pushed to the URL after a short pause
  const [q, setQ] = useState(filters.q);
  const [seen, setSeen] = useState(filters.q);
  const [pushed, setPushed] = useState(filters.q.trim());
  if (seen !== filters.q) {
    // the URL changed: adopt it unless it's the search we pushed ourselves
    setSeen(filters.q);
    if (filters.q.trim() !== pushed) {
      setQ(filters.q);
      setPushed(filters.q.trim());
    }
  }
  useEffect(() => {
    if (q.trim() === pushed) return;
    const t = setTimeout(() => {
      setPushed(q.trim());
      setFilters({ q });
    }, 250);
    return () => clearTimeout(t);
  }, [q, pushed, setFilters]);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Sponsor | null>(null);
  const [deleting, setDeleting] = useState<Sponsor | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const memberMap = useMemo(() => new Map<string, Member>(members.map((m) => [m.id, m])), [members]);
  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const s of sponsors) c.set(s.ownerId, (c.get(s.ownerId) ?? 0) + 1);
    return c;
  }, [sponsors]);
  const memberOptions = useMemo(() => {
    const list = members.map((m) => ({ id: m.id, name: m.name, n: counts.get(m.id) ?? 0 }));
    if (filters.member && !memberMap.has(filters.member)) list.push({ id: filters.member, name: "Unknown member", n: counts.get(filters.member) ?? 0 });
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [members, counts, filters.member, memberMap]);

  const rows = useMemo(() => applyFilters(sponsors, filters), [sponsors, filters]);
  const stats = useMemo(
    () => ({
      total: sponsors.length,
      waiting: sponsors.filter((s) => WAITING.includes(s.status)).length,
      agreed: sponsors.filter((s) => AGREED.includes(s.status)).length,
      refused: sponsors.filter((s) => s.status === "refused").length,
      dupes: sponsors.filter(isDupe).length,
    }),
    [sponsors],
  );

  const liveSelected = useMemo(() => sponsors.filter((s) => selected.has(s.id)), [sponsors, selected]);
  const toggle = useCallback((id: string) => setSelected((p) => {
    const n = new Set(p);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  }), []);

  // panel: the owner's latest email for this sponsor
  const openSponsor = useMemo(() => sponsors.find((s) => s.id === openId) ?? null, [sponsors, openId]);
  const { emails: rawEmails } = useMyEmails(openSponsor?.ownerId);
  const panelRow = useMemo(() => {
    if (!openSponsor) return null;
    const emails = linkEmails(rawEmails, sponsors);
    return buildRows(emails, sponsors, openSponsor.ownerId).find((r) => r.key === openSponsor.id) ?? null;
  }, [openSponsor, rawEmails, sponsors]);

  const hasFilters = !!(filters.q || filters.member || filters.type || filters.status.length || filters.research !== "all" || filters.dupes);
  const tile = (st: SponsorStatus[] | null, dupes = false) => {
    if (dupes) return filters.dupes && !filters.status.length;
    if (st === null) return !hasFilters;
    return !filters.dupes && same(filters.status, st);
  };
  const pickTile = (st: SponsorStatus[] | null, dupes = false) =>
    setFilters(dupes ? { dupes: !filters.dupes, status: [] } : { status: st ?? [], dupes: false, ...(st === null ? { q: "", member: "", type: "", research: "all" as Research } : {}) });

  function exportCsv() {
    const list = liveSelected.length ? liveSelected : rows;
    const csv = toCsv(list.map((s) => ({ s, group: typeLabel(s.partnerType), refusal: s.refusal?.category && s.status === "refused" ? REFUSAL_LABELS[s.refusal.category] : "", points: scoreOf(s).total })));
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `sponsors-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${list.length} ${list.length === 1 ? "sponsor" : "sponsors"}`);
  }

  async function deleteMany() {
    setBusy(true);
    const targets = liveSelected;
    const res = await Promise.allSettled(targets.map((s) => adminDeleteSponsor(s.id)));
    const failed = targets.filter((_, i) => res[i].status === "rejected");
    setBusy(false);
    setBulkOpen(false);
    setSelected(new Set(failed.map((s) => s.id)));
    const ok = targets.length - failed.length;
    if (ok) toast.success(`Deleted ${ok} ${ok === 1 ? "sponsor" : "sponsors"}`);
    if (failed.length) toast.error(`Couldn't delete ${failed.length}. They're still selected. Try again.`);
  }

  const [delBusy, setDelBusy] = useState(false);
  const noData = !loading && sponsors.length === 0;

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-20">
      <motion.header initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: EASE }} className="space-y-5">
        <div>
          <h1 className="font-display text-3xl font-bold">All sponsors</h1>
          <p className="mt-1 text-muted">Every company the team has logged, in one place.</p>
        </div>
        <div role="group" aria-label="Quick filters" className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
          <Tile label="Total" value={stats.total} color="var(--fg)" active={tile(null)} onClick={() => pickTile(null)} />
          <Tile label="Waiting" value={stats.waiting} color="var(--amber)" active={tile(WAITING)} onClick={() => pickTile(WAITING)} />
          <Tile label="Agreed" value={stats.agreed} color="var(--mint)" active={tile(AGREED)} onClick={() => pickTile(AGREED)} />
          <Tile label="Said no" value={stats.refused} color="var(--coral)" active={tile(SAID_NO)} onClick={() => pickTile(SAID_NO)} />
          <Tile label="Possible duplicates" value={stats.dupes} color="var(--gold)" active={tile(null, true)} onClick={() => pickTile(null, true)} />
        </div>
      </motion.header>

      <section aria-label="Filters" className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))]">
          <label className="relative block min-w-0 sm:col-span-2 lg:col-span-1">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted">Search</span>
            <span className="relative block">
              <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Company, email, phone, website, pain point"
                className={cn("h-11 w-full rounded-full border border-line bg-raised pl-10 pr-4 text-sm outline-none transition-colors duration-150 focus:border-sky", FOCUS)}
              />
            </span>
          </label>
          <Select label="Member" value={filters.member} onChange={(v) => setFilters({ member: v })}>
            <option value="">All members</option>
            {memberOptions.map((m) => (
              <option key={m.id} value={m.id}>{m.name} ({m.n})</option>
            ))}
          </Select>
          <Select label="Type" value={filters.type} onChange={(v) => setFilters({ type: v as PointGroup | "" })}>
            <option value="">All types</option>
            {PARTNER_GROUPS.map((g) => (
              <option key={g} value={g}>{GROUP_LABEL[g]}</option>
            ))}
          </Select>
          <Select label="Research" value={filters.research} onChange={(v) => setFilters({ research: v as Research })}>
            <option value="all">All</option>
            <option value="ready">Ready</option>
            <option value="pending">Pending</option>
          </Select>
          <Select label="Sort by" value={filters.sort} onChange={(v) => setFilters({ sort: v as Sort })}>
            {SORTS.map((x) => (
              <option key={x.key} value={x.key}>{x.label}</option>
            ))}
          </Select>
        </div>

        <div role="group" aria-label="Filter by status" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
          {STATUSES.map((st) => {
            const on = filters.status.includes(st);
            const m = STATUS_META[st];
            return (
              <button
                key={st}
                type="button"
                aria-pressed={on}
                onClick={() => setFilters({ status: on ? filters.status.filter((x) => x !== st) : [...filters.status, st] })}
                className={cn("inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors duration-150", on ? "border-sky bg-sky/15 text-fg" : "border-line text-muted hover:text-fg", FOCUS)}
              >
                <span aria-hidden className="size-2 rounded-full" style={{ background: m.color }} />
                {m.label}
              </button>
            );
          })}
        </div>

        <div className="flex min-h-10 flex-wrap items-center gap-3 text-sm" aria-live="polite">
          <span className="text-muted">
            {loading ? "Loading…" : `${rows.length} of ${sponsors.length} ${sponsors.length === 1 ? "sponsor" : "sponsors"}`}
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={() => { setQ(""); setPushed(""); router.replace(pathname, { scroll: false }); }}
              className={cn("inline-flex h-10 items-center gap-1.5 rounded-full px-3 font-semibold text-sky hover:bg-sky/10", FOCUS)}
            >
              <X aria-hidden className="size-4" />
              Clear filters
            </button>
          )}
          <button
            type="button"
            onClick={exportCsv}
            disabled={rows.length === 0}
            className={cn("ml-auto inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 font-semibold transition-colors duration-150 hover:bg-fg/5 disabled:opacity-40", FOCUS)}
          >
            <Download aria-hidden className="size-4" />
            Export CSV
          </button>
        </div>
      </section>

      {error ? (
        <p role="alert" className="rounded-3xl border border-dashed border-coral/50 p-10 text-center text-sm">
          Couldn&apos;t load sponsors. Refresh the page to try again.
        </p>
      ) : loading ? (
        <div className="h-64 animate-pulse rounded-3xl bg-raised" aria-busy="true" />
      ) : rows.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line p-10 text-center">
          <p className="font-display text-lg font-bold">{noData ? "No sponsors yet" : "No sponsors match"}</p>
          <p className="mt-1 text-sm text-muted">{noData ? "Companies the team logs will show up here." : "Try a different search or clear the filters."}</p>
          {!noData && hasFilters && (
            <button type="button" onClick={() => { setQ(""); setPushed(""); router.replace(pathname, { scroll: false }); }} className={cn("mt-4 h-11 rounded-full bg-sky px-5 text-sm font-semibold text-[#071a33] hover:brightness-110", FOCUS)}>
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <SponsorTable rows={rows} members={memberMap} h={{ selected, onToggle: toggle, onOpen: (s) => setOpenId(s.id), onEdit: setEditing, onDelete: setDeleting }} />
      )}

      <AnimatePresence>
        {liveSelected.length > 0 && (
          <motion.div
            role="region"
            aria-label="Bulk actions"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduce ? 0 : 16 }}
            transition={{ duration: 0.2, ease: EASE }}
            className="fixed inset-x-3 bottom-24 z-50 mx-auto flex max-w-xl flex-wrap items-center gap-2 rounded-2xl border border-line bg-raised/95 p-2 pl-4 shadow-2xl backdrop-blur lg:bottom-6 lg:left-[248px]"
          >
            <span className="mr-auto text-sm font-semibold">{liveSelected.length} selected</span>
            <button type="button" onClick={() => setSelected(new Set())} className={cn("h-10 rounded-full px-3 text-sm font-semibold text-muted hover:text-fg", FOCUS)}>
              Clear
            </button>
            <button type="button" onClick={exportCsv} className={cn("inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-sm font-semibold hover:bg-fg/5", FOCUS)}>
              <Download aria-hidden className="size-4" />
              Export CSV
            </button>
            <button type="button" onClick={() => setBulkOpen(true)} className={cn("inline-flex h-10 items-center gap-2 rounded-full bg-coral px-4 text-sm font-semibold text-[#071a33] hover:brightness-110", FOCUS)}>
              <Trash2 aria-hidden className="size-4" />
              Delete selected
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <EmailPanel readOnly row={panelRow} busy={false} suspended={false} onClose={() => setOpenId(null)} onReply={() => {}} onRefuse={() => {}} />

      <EditSponsor
        key={editing?.id ?? "closed"}
        sponsor={editing}
        onClose={() => setEditing(null)}
        onSave={async (patch) => {
          if (!editing) return false;
          try {
            await adminUpdateSponsor(editing.id, patch, profile?.id ?? "admin", editing.status);
            toast.success(`${patch.name?.trim() || editing.name} updated`);
            return true;
          } catch {
            toast.error("Couldn't update this sponsor. Try again.");
            return false;
          }
        }}
      />

      <DeleteSponsorDialog
        sponsor={deleting}
        busy={delBusy}
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          setDelBusy(true);
          try {
            await adminDeleteSponsor(deleting.id);
            setSelected((p) => { const n = new Set(p); n.delete(deleting.id); return n; });
            toast.success(`Deleted ${deleting.name}`);
            setDeleting(null);
          } catch {
            toast.error("Couldn't delete this sponsor. Try again.");
          } finally {
            setDelBusy(false);
          }
        }}
      />

      <BulkDeleteDialog count={bulkOpen ? liveSelected.length : 0} busy={busy} onCancel={() => setBulkOpen(false)} onConfirm={() => void deleteMany()} />
    </div>
  );
}
