"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  Copy,
  Mail,
  PartyPopper,
  Pencil,
  Phone,
  Trash2,
  User,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/app/shell";
import { EditSponsor } from "@/components/member/add-sponsor";
import { DeleteSponsorDialog } from "@/components/sponsors/delete-sponsor-dialog";
import { DuplicateCompareDialog } from "@/components/sponsors/duplicate-compare-dialog";
import { STATUS_META, TYPE_COLOR } from "@/lib/constants";
import { formatMatchedFields } from "@/lib/duplicates";
import { useAuth } from "@/lib/firebase/auth-context";
import {
  adminDeleteSponsor,
  adminUpdateSponsor,
  approveSponsor,
} from "@/lib/firebase/data";
import { REPEAT_PENALTY, collectPointsFor } from "@/lib/scoring";
import { formatScoreBreakdown, scoreOf, typeLabel } from "@/lib/scoring";
import type { Sponsor } from "@/types";

type Pick = "different" | "same" | "repeat";

const plainName = (v: string) =>
  v
    .toLowerCase()
    .replace(/\b(co|company|group|inc|ltd|llc|egypt|eg|the|for|and)\b/g, " ")
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, "");

/** A suggested answer for a flagged entry, worked out from the data. Only a hint: the admin still picks. */
function suggest(s: Sponsor, match: Sponsor | undefined): { pick: Pick; why: string } | null {
  const flag = s.duplicateFlag;
  if (!flag || !match) return null;
  if (match.ownerId === s.ownerId) return { pick: "repeat", why: `${s.ownerName} logged both entries.` };
  const a = plainName(s.name);
  const b = plainName(match.name);
  const sameName = !!a && !!b && (a === b || a.includes(b) || b.includes(a));
  const companyLink = (flag.matchedOn ?? []).some((f) => f === "website" || f === "facebook" || f === "instagram" || f === "linkedin");
  if (sameName || companyLink) {
    const otherEmail = !!s.email?.trim() && !!match.email?.trim() && s.email.trim().toLowerCase() !== match.email.trim().toLowerCase();
    return {
      pick: "same",
      why: `${sameName ? "Same name" : "Same company link"} as ${match.ownerName}'s entry.${otherEmail ? " The email is different, so it stays in their list." : ""}`,
    };
  }
  return { pick: "different", why: "Only the contact details match and the names are different." };
}

export function ApprovalQueue({
  sponsors,
  limit = 5,
}: {
  sponsors: Sponsor[];
  limit?: number;
}) {
  const { profile } = useAuth();
  const [handled, setHandled] = useState<string[]>([]);
  const [comparing, setComparing] = useState<Sponsor | null>(null);
  const [editing, setEditing] = useState<Sponsor | null>(null);
  const [deleting, setDeleting] = useState<Sponsor | null>(null);
  const [busy, setBusy] = useState(false);

  // Flagged possible-duplicates appear first, then unapproved, then newest unreviewed entries.
  const pending = sponsors
    .filter((s) => !s.reviewed && !handled.includes(s.id))
    .sort(
      (a, b) =>
        Number(!!b.duplicateFlag) - Number(!!a.duplicateFlag) ||
        Number(a.approved) - Number(b.approved),
    );
  const visible = pending.slice(0, limit);

  const confirmEntry = async (s: Sponsor) => {
    setHandled((h) => [...h, s.id]);
    try {
      const pts = await approveSponsor(s.id);
      if (s.duplicateFlag) {
        toast.success(
          pts
            ? `Confirmed different (+${pts} pts to ${s.ownerName})`
            : s.sharedFrom
              ? `Kept. ${s.ownerName} keeps the points.`
              : `${s.name} confirmed as a separate company`,
        );
      } else {
        toast.success(
          pts
            ? `+${pts} points to ${s.ownerName}`
            : `${s.name} marked as checked`,
        );
      }
      if (comparing?.id === s.id) setComparing(null);
    } catch {
      setHandled((h) => h.filter((id) => id !== s.id));
      toast.error(`Couldn't confirm ${s.name}. Try again.`);
    }
  };

  const adminCall = async (path: string, id: string) => {
    const { auth } = await import("@/lib/firebase/client");
    const token = await auth.currentUser?.getIdToken();
    const res = await fetch(path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id }),
    });
    const j = (await res.json().catch(() => ({}))) as {
      error?: string;
      outcome?: string;
      points?: number;
      added?: string[];
    };
    if (!res.ok) throw new Error(j.error ?? `Failed (${res.status})`);
    return j;
  };

  /** Same company found again: the finder keeps the points minus one. */
  const sameMinusOne = async (s: Sponsor) => {
    setHandled((h) => [...h, s.id]);
    try {
      const r = await adminCall("/api/sponsors/merge", s.id);
      const what =
        r.outcome === "store"
          ? "Different email, so it stays in their list."
          : r.outcome === "added"
            ? `Added ${r.added?.join(", ")} to the first entry.`
            : "Nothing new, points only.";
      toast.success(`${s.ownerName}: ${r.points} points for ${s.name}`, {
        description: what,
      });
      if (comparing?.id === s.id) setComparing(null);
    } catch (e) {
      setHandled((h) => h.filter((id) => id !== s.id));
      toast.error(
        e instanceof Error ? e.message : `Couldn't save ${s.name}. Try again.`,
      );
    }
  };

  /** Same company logged again: remove it and take a point off its owner. */
  const removeRepeat = async (s: Sponsor) => {
    setHandled((h) => [...h, s.id]);
    try {
      await adminCall("/api/sponsors/repeat", s.id);
      toast.success(
        `Removed the repeat. ${s.ownerName} lost its points and ${Math.abs(REPEAT_PENALTY)} more.`,
      );
      if (comparing?.id === s.id) setComparing(null);
    } catch (e) {
      setHandled((h) => h.filter((id) => id !== s.id));
      toast.error(
        e instanceof Error
          ? e.message
          : `Couldn't remove ${s.name}. Try again.`,
      );
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await adminDeleteSponsor(deleting.id);
      setHandled((h) => [...h, deleting.id]);
      toast.success(
        deleting.duplicateFlag
          ? `Deleted duplicate ${deleting.name}. ${deleting.ownerName}'s points updated.`
          : `Deleted ${deleting.name}.`,
      );
      if (comparing?.id === deleting.id) setComparing(null);
      setDeleting(null);
    } catch {
      toast.error(`Couldn't delete ${deleting.name}. Try again.`);
    } finally {
      setBusy(false);
    }
  };

  const comparedMatch = comparing?.duplicateFlag?.matchId
    ? (sponsors.find((x) => x.id === comparing.duplicateFlag!.matchId) ?? null)
    : null;

  return (
    <section className="rounded-3xl border border-line bg-raised p-6 sm:p-8">
      <h2 className="font-display text-xl font-bold">New entries</h2>
      <p className="mt-1 text-sm text-muted">
        Possible duplicates come first. Open the yellow box to compare, then
        pick one: different companies (full points), the same company found
        again (one point less), or a repeat (removed, one point off).
      </p>

      <ul className="mt-6 flex flex-col">
        <AnimatePresence initial={false} mode="popLayout">
          {visible.map((s, i) => {
            const sc = scoreOf(s);
            const flag = s.duplicateFlag;
            const match = flag?.matchId
              ? sponsors.find((x) => x.id === flag.matchId)
              : undefined;
            const matchName = match?.name ?? flag?.matchName ?? "another entry";
            const hint = suggest(s, match);
            const ring = (p: Pick) => (hint?.pick === p ? " ring-2 ring-current ring-offset-2 ring-offset-raised" : "");
            const sameText = flag?.matchedOn?.length
              ? `same ${formatMatchedFields(flag.matchedOn)}`
              : "";

            return (
              <motion.li
                key={s.id}
                layout
                initial={{ opacity: 0, y: 14 }}
                animate={{
                  opacity: 1,
                  y: 0,
                  transition: { delay: 0.1 + i * 0.06 },
                }}
                exit={{ opacity: 0, x: 60, transition: { duration: 0.3 } }}
                className="border-t border-line py-4 first:border-t-0"
              >
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-medium">{s.name}</span>
                      <span
                        className="rounded-full px-2 py-0.5 text-xs font-medium"
                        style={{
                          color: TYPE_COLOR[s.partnerType],
                          background: `color-mix(in srgb, ${TYPE_COLOR[s.partnerType]} 15%, transparent)`,
                        }}
                      >
                        {typeLabel(s.partnerType)}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span>{s.ownerName}</span>
                      <StatusBadge {...STATUS_META[s.status]} />
                      {s.approved ? (
                        <span
                          title={formatScoreBreakdown(sc)}
                          className="font-semibold text-mint"
                        >
                          Auto-approved +{sc.total}
                        </span>
                      ) : (
                        <span className="font-semibold text-amber">
                          Pending review, 0 pts
                        </span>
                      )}
                    </div>
                    {/* What was entered, so a quick look is enough to decide */}
                    {[s.contactName, s.email, s.phone].some((v) => v?.trim()) ? (
                      <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted">
                        {s.contactName?.trim() && (
                          <span className="inline-flex items-center gap-1">
                            <User className="size-3" aria-label="Contact" />
                            {s.contactName}
                          </span>
                        )}
                        {s.email?.trim() && (
                          <span className="inline-flex min-w-0 items-center gap-1">
                            <Mail className="size-3 shrink-0" aria-label="Email" />
                            <span className="truncate">{s.email}</span>
                          </span>
                        )}
                        {s.phone?.trim() && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="size-3" aria-label="Phone" />
                            {s.phone}
                          </span>
                        )}
                      </p>
                    ) : (
                      <p className="mt-1.5 text-xs font-medium text-amber">
                        No contact details entered
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {!flag && (
                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.08 }}
                        whileTap={{ scale: 0.92 }}
                        onClick={() => void confirmEntry(s)}
                        aria-label={`Mark ${s.name} as checked`}
                        title="Looks good"
                        className="flex size-9 pointer-coarse:size-11 items-center justify-center rounded-full bg-mint/20 text-mint transition-colors hover:bg-mint hover:text-[#071a33]"
                      >
                        <Check className="size-4" />
                      </motion.button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditing(s)}
                      aria-label={`Edit ${s.name}`}
                      title="Edit sponsor"
                      className="flex size-9 pointer-coarse:size-11 items-center justify-center rounded-full border border-line text-muted transition-colors hover:bg-fg/5 hover:text-fg"
                    >
                      <Pencil className="size-3.5" aria-hidden />
                    </button>

                    {!flag && (
                      <button
                        type="button"
                        onClick={() => setDeleting(s)}
                        aria-label={`Delete ${s.name}`}
                        title="Delete sponsor"
                        className="flex size-9 pointer-coarse:size-11 items-center justify-center rounded-full bg-coral/20 text-coral transition-colors hover:bg-coral hover:text-[#071a33]"
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                      </button>
                    )}
                  </div>
                </div>

                {flag && (
                  <button
                    type="button"
                    onClick={() => setComparing(s)}
                    className="mt-3 flex w-full items-start gap-2 rounded-xl border border-amber/40 bg-amber/10 px-3 py-2 text-left text-xs transition-colors hover:bg-amber/15"
                  >
                    <AlertTriangle
                      className="mt-0.5 size-3.5 shrink-0 text-amber"
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1">
                      <span className="font-semibold text-fg">
                        {s.sharedFrom
                          ? flag.reason ||
                            `${s.ownerName} found ${matchName} again`
                          : `${s.ownerName} says this is different from ${matchName}${sameText ? ` (${sameText})` : ""}`}
                      </span>
                      <span className="mt-0.5 block text-muted">
                        {match
                          ? `Existing entry logged by ${match.ownerName}. `
                          : ""}
                        Click to compare side by side.
                      </span>
                      {hint && (
                        <span className="mt-1.5 block font-semibold text-fg">
                          Suggested: {hint.pick === "different" ? "Different" : hint.pick === "same" ? "Same" : "Repeat"}.{" "}
                          <span className="font-normal text-muted">{hint.why}</span>
                        </span>
                      )}
                    </span>
                  </button>
                )}
                {flag && (
                  <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => void confirmEntry(s)}
                      title="They're different companies. Full points."
                      className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-mint/15 px-3 text-sm font-semibold text-mint transition-colors hover:bg-mint hover:text-[#071a33]${ring("different")}`}
                    >
                      <Check className="size-4" aria-hidden />
                      Different: +{collectPointsFor(s.partnerType, false)}
                    </button>
                    <button
                      type="button"
                      onClick={() => void sameMinusOne(s)}
                      title="Same company found again. One point less. A different email stays theirs; anything else new goes to the first entry."
                      className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-amber/15 px-3 text-sm font-semibold text-amber transition-colors hover:bg-amber hover:text-[#071a33]${ring("same")}`}
                    >
                      <Copy className="size-4" aria-hidden />
                      Same: +{collectPointsFor(s.partnerType, true)}
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeRepeat(s)}
                      title={`A repeat. Removes it with its points and takes ${Math.abs(REPEAT_PENALTY)} more point off ${s.ownerName}.`}
                      className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-coral/15 px-3 text-sm font-semibold text-coral transition-colors hover:bg-coral hover:text-[#071a33]${ring("repeat")}`}
                    >
                      <Trash2 className="size-4" aria-hidden />
                      Repeat: remove, {REPEAT_PENALTY}
                    </button>
                  </div>
                )}
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>

      {pending.length === 0 && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="mt-8 flex items-center gap-3 text-sm text-muted"
        >
          <PartyPopper className="size-5 text-gold" /> Nothing new to check.
        </motion.div>
      )}

      <DuplicateCompareDialog
        key={comparing ? `compare-${comparing.id}` : "compare-closed"}
        open={!!comparing}
        title="Possible duplicate review"
        subtitle={
          comparing?.duplicateFlag
            ? `${comparing.ownerName} said these are different companies${
                comparing.duplicateFlag.matchedOn?.length
                  ? ` (matched on ${formatMatchedFields(comparing.duplicateFlag.matchedOn)})`
                  : ""
              }.`
            : undefined
        }
        candidate={comparing}
        matches={
          comparing
            ? [
                {
                  existing: comparedMatch,
                  existingLabel: comparedMatch
                    ? `Existing · ${comparedMatch.ownerName}`
                    : "Existing entry",
                  matchedOn: comparing.duplicateFlag?.matchedOn ?? [],
                },
              ]
            : []
        }
        busy={busy}
        onClose={() => setComparing(null)}
        onConfirmDifferent={() => comparing && void confirmEntry(comparing)}
        onMarkDuplicate={() => comparing && void removeRepeat(comparing)}
        onSameMinusOne={() => comparing && void sameMinusOne(comparing)}
      />

      <EditSponsor
        key={editing ? `edit-${editing.id}` : "edit-closed"}
        sponsor={editing}
        onClose={() => setEditing(null)}
        onSave={async (patch) => {
          if (!editing) return false;
          try {
            await adminUpdateSponsor(
              editing.id,
              patch,
              profile?.id ?? "admin",
              editing.status,
            );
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
        busy={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
      />
    </section>
  );
}
