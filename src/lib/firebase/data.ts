"use client";

import {
  getDocs,
  deleteDoc,
  getDoc,
  setDoc,
  where,
  arrayUnion,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import { db } from "./client";
import { collectPointsFor } from "@/lib/scoring";
import type { HrNote, HrRecord, HrStats } from "@/lib/hr";
import type { DuplicateFlag, EventTag, Member, PartnerType, Refusal, RefusalCategory, Sponsor, SponsorStatus } from "@/types";

export type { DuplicateFlag };

function iso(v: unknown) {
  return v instanceof Timestamp ? v.toDate().toISOString() : typeof v === "string" ? v : new Date().toISOString();
}

// Last snapshot of each live query, so moving between pages shows data at once instead of an empty flash.
// The live listener still re-attaches and replaces it. Cleared on sign-out.
const cache = new Map<string, unknown>();
export function clearDataCache() {
  cache.clear();
}
function cached<T>(key: string) {
  return cache.get(key) as T | undefined;
}

export function useSponsors(enabled = true) {
  const [sponsors, setSponsors] = useState<Sponsor[]>(() => cached<Sponsor[]>("sponsors") ?? []);
  const [loading, setLoading] = useState(() => !cache.has("sponsors"));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    return onSnapshot(
      query(collection(db, "sponsors"), orderBy("updatedAt", "desc")),
      (snap) => {
        const list =
          snap.docs.map((d) => {
            const x = d.data();
            return {
              ...(x as Sponsor),
              id: d.id,
              facebook: typeof x.facebook === "string" ? x.facebook : "",
              instagram: typeof x.instagram === "string" ? x.instagram : "",
              linkedin: typeof x.linkedin === "string" ? x.linkedin : "",
              phone: typeof x.phone === "string" ? x.phone : "",
              email: typeof x.email === "string" ? x.email : "",
              website: typeof x.website === "string" ? x.website : "",
              description: typeof x.description === "string" ? x.description : "",
              updatedAt: iso(x.updatedAt),
              createdAt: x.createdAt ? iso(x.createdAt) : undefined,
            };
          });
        cache.set("sponsors", list);
        setSponsors(list);
        setLoading(false);
      },
      (e) => {
        setError(e.message);
        setLoading(false);
      },
    );
  }, [enabled]);

  // Half-point credits live with the sponsors but are never listed, emailed or edited. They only count toward points.
  const split = useMemo(() => ({ list: sponsors.filter((x) => !x.creditOnly), credits: sponsors.filter((x) => x.creditOnly) }), [sponsors]);
  /** Everything that earns points: real entries plus credits. Use this for scores and ratings. */
  const scored = sponsors;
  return { sponsors: split.list, credits: split.credits, scored, loading, error };
}

export function useMembers(enabled = true) {
  const [members, setMembers] = useState<Member[]>(() => cached<Member[]>("members") ?? []);
  useEffect(() => {
    if (!enabled) return;
    return onSnapshot(collection(db, "users"), (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as Member), id: d.id }));
      cache.set("members", list);
      setMembers(list);
    });
  }, [enabled]);
  return members;
}

export type NewSponsor = Pick<
  Sponsor,
  "name" | "partnerType" | "website" | "email" | "phone" | "facebook" | "instagram" | "linkedin" | "description"
> & { painPoint?: string; events?: EventTag[]; contactName?: string };

/**
 * New sponsors count immediately (even when flagged as a possible different company after a contact match,
 * in which case an admin can confirm or delete the duplicate).
 */
export async function createSponsor(
  input: NewSponsor,
  owner: { id: string; name: string },
  flag?: DuplicateFlag | null,
) {
  const ref = doc(collection(db, "sponsors"));
  const pts = collectPointsFor(input.partnerType, false);
  await setDoc(ref, {
    ...input,
    name: input.name.trim(),
    website: input.website.trim(),
    email: input.email.trim(),
    contactName: (input.contactName ?? "").trim(),
    phone: input.phone.trim(),
    facebook: input.facebook.trim(),
    instagram: input.instagram.trim(),
    linkedin: input.linkedin.trim(),
    description: input.description.trim(),
    ownerId: owner.id,
    ownerName: owner.name,
    status: "not_contacted",
    refusal: null,
    approved: true,
    reviewed: false,
    duplicateFlag: flag ?? null,
    points: pts,
    statusHistory: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  void requestAnalysis(ref.id);
  return ref.id;
}

export async function setStatus(id: string, status: SponsorStatus, by: string, refusal: Refusal | null = null) {
  await updateDoc(doc(db, "sponsors", id), {
    status,
    refusal: status === "refused" ? refusal : null,
    statusHistory: arrayUnion({ status, by, at: Timestamp.now() }),
    updatedAt: serverTimestamp(),
  });
}

export type SponsorPatch = {
  name?: string;
  partnerType?: PartnerType;
  events?: EventTag[];
  website?: string;
  email?: string;
  contactName?: string;
  phone?: string;
  facebook?: string;
  instagram?: string;
  linkedin?: string;
  description?: string;
  status?: SponsorStatus;
  refusal?: Refusal | null;
};

/** Edit a sponsor's details, status, or refusal reason. Admins can edit any entry; members only their own (rules enforce it). */
export async function adminUpdateSponsor(
  id: string,
  patch: SponsorPatch,
  by = "admin",
  prevStatus?: SponsorStatus,
) {
  const update: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.name !== undefined) update.name = patch.name.trim();
  if (patch.partnerType !== undefined) update.partnerType = patch.partnerType;
  if (patch.events !== undefined) update.events = patch.events;
  if (patch.website !== undefined) update.website = patch.website.trim();
  if (patch.email !== undefined) update.email = patch.email.trim();
  if (patch.contactName !== undefined) update.contactName = patch.contactName.trim();
  if (patch.phone !== undefined) update.phone = patch.phone.trim();
  if (patch.facebook !== undefined) update.facebook = patch.facebook.trim();
  if (patch.instagram !== undefined) update.instagram = patch.instagram.trim();
  if (patch.linkedin !== undefined) update.linkedin = patch.linkedin.trim();
  if (patch.description !== undefined) update.description = patch.description.trim();
  if (patch.status !== undefined) {
    update.status = patch.status;
    update.refusal = patch.status === "refused" ? (patch.refusal ?? null) : null;
    if (patch.status !== prevStatus) {
      update.statusHistory = arrayUnion({ status: patch.status, by, at: Timestamp.now() });
    }
  } else if (patch.refusal !== undefined) {
    update.refusal = patch.refusal;
  }
  await updateDoc(doc(db, "sponsors", id), update);
}

/** Admin only: permanently delete a sponsor (its computed points disappear automatically). */
export async function adminDeleteSponsor(id: string) {
  await deleteDoc(doc(db, "sponsors", id));
}

/** Admin only. Marks an entry as checked/confirmed (and approves if it wasn't). */
export async function approveSponsor(id: string) {
  return runTransaction(db, async (tx) => {
    const ref = doc(db, "sponsors", id);
    const snap = await tx.get(ref);
    const s = snap.data() as Sponsor | undefined;
    if (!s) throw new Error("This sponsor no longer exists.");
    if (s.approved) {
      tx.update(ref, { reviewed: true });
      return 0;
    }
    const pts = collectPointsFor(s.partnerType, !!s.sharedFrom);
    tx.update(ref, { approved: true, reviewed: true, points: pts, approvedAt: serverTimestamp() });
    return pts;
  });
}

export async function rejectSponsor(id: string) {
  await updateDoc(doc(db, "sponsors", id), { reviewed: true, approved: false, points: 0 });
}

export type EmailReply = "waiting" | "replied" | "accepted" | "refused";

export type EmailLog = {
  id: string;
  senderId: string;
  senderName: string;
  to: string;
  company: string;
  sponsorId: string;
  subject: string;
  body: string;
  reply: EmailReply;
  refusalCategory?: RefusalCategory | "";
  attachments?: string[];
  sentAt: string;
};

/** Emails a member sent from the site, newest first. Members can read their own; admins can read anyone's. */
export function useMyEmails(uid: string | undefined) {
  const [emails, setEmails] = useState<EmailLog[]>(() => cached<EmailLog[]>(`emails:${uid}`) ?? []);
  const [loading, setLoading] = useState(() => !cache.has(`emails:${uid}`));
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      query(collection(db, "emailLogs"), where("senderId", "==", uid)),
      (snap) => {
        const list = snap.docs.map((d) => {
          const x = d.data();
          return { ...(x as EmailLog), id: d.id, reply: (x.reply as EmailReply) ?? "waiting", body: x.body ?? "", sentAt: iso(x.sentAt) };
        });
        list.sort((a, b) => b.sentAt.localeCompare(a.sentAt));
        cache.set(`emails:${uid}`, list);
        setEmails(list);
        setLoading(false);
      },
      () => setLoading(false),
    );
  }, [uid]);
  return { emails, loading };
}

const REPLY_TO_STATUS: Record<EmailReply, SponsorStatus | null> = {
  waiting: "contacted",
  replied: "replied",
  accepted: "accepted",
  refused: null, // refusals go through the refusal form so the reason is captured
};

/** Updates an email's reply status, and the linked sponsor's status when the member owns it. */
export async function setEmailReply(email: EmailLog, reply: EmailReply, sponsor?: Sponsor | null, by?: string) {
  await updateDoc(doc(db, "emailLogs", email.id), { reply, replyAt: serverTimestamp() });
  const next = REPLY_TO_STATUS[reply];
  if (next && sponsor && by && sponsor.ownerId === by && sponsor.status !== next) await setStatus(sponsor.id, next, by);
}

/**
 * Marks an email as refused with a reason. Also marks the linked sponsor as refused
 * (when the member owns it) so the reason shows up in Refusal insights.
 */
export async function setEmailRefusal(
  email: EmailLog,
  category: RefusalCategory,
  sponsor: Sponsor | null | undefined,
  by: string,
  details = "",
  selfAssessment = "",
) {
  await updateDoc(doc(db, "emailLogs", email.id), { reply: "refused", refusalCategory: category, replyAt: serverTimestamp() });
  if (sponsor && sponsor.ownerId === by) {
    await setStatus(sponsor.id, "refused", by, {
      category,
      details: details || sponsor.refusal?.details || "",
      memberSelfAssessment: selfAssessment || sponsor.refusal?.memberSelfAssessment || "",
    });
  }
}

/** Admin only: let a pending account into FR Hub. */
export async function approveUser(uid: string, by: string) {
  await updateDoc(doc(db, "users", uid), { approved: true, rejected: false, approvedBy: by, approvedAt: serverTimestamp() });
}

/** Admin only: refuse (or remove) someone's access. Their sponsors stay. */
export async function rejectUser(uid: string, by: string) {
  await updateDoc(doc(db, "users", uid), { approved: false, rejected: true, rejectedBy: by, rejectedAt: serverTimestamp() });
}

/** Admin only: promote or demote. */
export async function setUserRole(uid: string, role: Member["role"]) {
  await updateDoc(doc(db, "users", uid), { role });
}

/**
 * One-time cleanup before the real team starts: deletes every sponsor, duplicate key and email log,
 * and every non-admin profile. Admin profiles stay. Firestore rules only allow this for admins.
 */
export async function resetAllData(onProgress?: (done: number, total: number) => void) {
  const { getDocs, collection: col } = await import("firebase/firestore");
  const targets = [];
  for (const name of ["sponsors", "sponsorKeys", "emailLogs"]) {
    const snap = await getDocs(col(db, name));
    targets.push(...snap.docs.map((d) => d.ref));
  }
  const users = await getDocs(col(db, "users"));
  targets.push(...users.docs.filter((d) => d.data().role !== "admin").map((d) => d.ref));

  let done = 0;
  for (let i = 0; i < targets.length; i += 400) {
    const batch = writeBatch(db);
    targets.slice(i, i + 400).forEach((r) => batch.delete(r));
    await batch.commit();
    done += Math.min(400, targets.length - i);
    onProgress?.(done, targets.length);
  }
  return targets.length;
}

const STATUS_TO_REPLY: Partial<Record<SponsorStatus, EmailReply>> = {
  not_contacted: "waiting",
  contacted: "waiting",
  no_reply: "waiting",
  replied: "replied",
  follow_up: "replied",
  accepted: "accepted",
  closed: "accepted",
  refused: "refused",
};

/**
 * One source of truth: when an email is linked to a sponsor, its reply and refusal reason come
 * from the sponsor (the same data My sponsors and Refusal insights use). Unlinked emails keep their own.
 */
export function linkEmails(emails: EmailLog[], sponsors: Sponsor[]): EmailLog[] {
  const byId = new Map(sponsors.map((s) => [s.id, s]));
  return emails.map((e) => {
    const s = e.sponsorId ? byId.get(e.sponsorId) : undefined;
    if (!s) return e;
    return {
      ...e,
      reply: STATUS_TO_REPLY[s.status] ?? e.reply,
      refusalCategory: s.status === "refused" ? (s.refusal?.category ?? "") : "",
    };
  });
}

/** Lets a member edit how they appear (name, position, phone). Role and approval stay admin-only. */
export async function updateMyProfile(uid: string, p: { name: string; position: string; phone: string; contactEmail: string }) {
  await updateDoc(doc(db, "users", uid), {
    name: p.name.trim(),
    position: p.position.trim(),
    phone: p.phone.trim(),
    contactEmail: p.contactEmail.trim().toLowerCase(),
  });
  // Keep the name on the member's own sponsors in step with the profile.
  const name = p.name.trim();
  const mine = await getDocs(query(collection(db, "sponsors"), where("ownerId", "==", uid)));
  const stale = mine.docs.filter((d) => d.data().ownerName !== name);
  for (let i = 0; i < stale.length; i += 400) {
    const batch = writeBatch(db);
    stale.slice(i, i + 400).forEach((d) => batch.update(d.ref, { ownerName: name }));
    await batch.commit();
  }
}

export type BranchFacts = { facts: string; updatedBy?: string };

/** Branch numbers and proof points the AI uses in every outreach email (admins edit them). */
export function useBranchFacts() {
  const [value, setValue] = useState<BranchFacts | null>(null);
  useEffect(
    () =>
      onSnapshot(
        doc(db, "settings", "branch"),
        (snap) => setValue({ facts: (snap.data()?.facts as string) ?? "", updatedBy: snap.data()?.updatedBy as string | undefined }),
        () => setValue({ facts: "" }),
      ),
    [],
  );
  return value;
}

export async function saveBranchFacts(facts: string, by: string) {
  await setDoc(doc(db, "settings", "branch"), { facts: facts.trim().slice(0, 3000), updatedBy: by, updatedAt: serverTimestamp() });
}

export async function readBranchFacts() {
  return ((await getDoc(doc(db, "settings", "branch"))).data()?.facts as string) ?? "";
}

export type ScheduledEmail = {
  id: string;
  senderId: string;
  to: string;
  company: string;
  sponsorId: string;
  subject: string;
  body: string;
  attachments: { filename: string; url: string }[];
  sendAt: string;
  status: "scheduled" | "sending" | "sent" | "failed";
  error?: string;
  batchId: string;
};

/** A member's scheduled emails (admins may pass anyone's uid), soonest first. */
export function useScheduled(uid: string | undefined) {
  const [items, setItems] = useState<ScheduledEmail[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      query(collection(db, "scheduledEmails"), where("senderId", "==", uid)),
      (snap) => {
        const list = snap.docs.map((d) => {
          const x = d.data();
          return { ...(x as ScheduledEmail), id: d.id, sendAt: iso(x.sendAt) };
        });
        list.sort((a, b) => a.sendAt.localeCompare(b.sendAt));
        setItems(list);
        setLoading(false);
      },
      () => setLoading(false),
    );
  }, [uid]);
  return { items, loading };
}

/** Cancels a scheduled email that hasn't gone out yet. */
export async function cancelScheduled(id: string) {
  const { deleteDoc } = await import("firebase/firestore");
  await deleteDoc(doc(db, "scheduledEmails", id));
}

/** Saves a sponsor's pain point (owner or admin). Used from the email composer. */
export async function setPainPoint(id: string, painPoint: string) {
  await updateDoc(doc(db, "sponsors", id), { painPoint: painPoint.trim().slice(0, 1000), updatedAt: serverTimestamp() });
  void requestAnalysis(id);
}

/** Asks the server to research a sponsor in the background (fire and forget). */
export async function requestAnalysis(sponsorId: string) {
  try {
    const { auth } = await import("./client");
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    await fetch("/api/sponsors/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ sponsorId }),
      keepalive: true,
    });
  } catch {
    // the cron backfill picks it up later
  }
}

export type LibraryTemplate = { id: string; title: string; kind: string; body: string; addedBy?: string };

/** Admin-curated example emails. */
export function useEmailTemplates() {
  const [items, setItems] = useState<LibraryTemplate[]>([]);
  useEffect(
    () =>
      onSnapshot(
        collection(db, "emailTemplates"),
        (snap) => setItems(snap.docs.map((d) => ({ ...(d.data() as LibraryTemplate), id: d.id }))),
        () => setItems([]),
      ),
    [],
  );
  return items;
}

export async function saveEmailTemplate(t: { id?: string; title: string; kind: string; body: string }, by: string) {
  const data = { title: t.title.trim().slice(0, 120), kind: t.kind, body: t.body.trim().slice(0, 8000), addedBy: by, updatedAt: serverTimestamp() };
  if (t.id) await updateDoc(doc(db, "emailTemplates", t.id), data);
  else await setDoc(doc(collection(db, "emailTemplates")), { ...data, createdAt: serverTimestamp() });
}

export async function deleteEmailTemplate(id: string) {
  const { deleteDoc } = await import("firebase/firestore");
  await deleteDoc(doc(db, "emailTemplates", id));
}

// ---- HR -------------------------------------------------------------------

/** The server-built summary of counts and points per member (HR and admins only). */
export function useHrStats(enabled = true) {
  const [stats, setStats] = useState<HrStats | null>(() => cached<HrStats>("hrStats") ?? null);
  const [loading, setLoading] = useState(() => !cache.has("hrStats"));
  useEffect(() => {
    if (!enabled) return;
    return onSnapshot(
      doc(db, "hrStats", "summary"),
      (snap) => {
        const x = snap.data();
        const next = x ? ({ ...(x as HrStats), updatedAt: iso(x.updatedAt) }) : null;
        if (next) cache.set("hrStats", next);
        setStats(next);
        setLoading(false);
      },
      () => setLoading(false),
    );
  }, [enabled]);
  return { stats, loading };
}

/** Asks the server to rebuild the HR summary now. */
export async function refreshHrStats() {
  const { auth } = await import("./client");
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error("Sign in again to continue.");
  const res = await fetch("/api/hr/refresh", { method: "POST", headers: { Authorization: `Bearer ${token}` } });
  const j = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(j.error ?? `Refresh failed (${res.status})`);
}

export function useHrNotes(memberId?: string) {
  const [notes, setNotes] = useState<HrNote[]>([]);
  useEffect(() => {
    const q = memberId ? query(collection(db, "hrNotes"), where("memberId", "==", memberId)) : collection(db, "hrNotes");
    return onSnapshot(
      q,
      (snap) =>
        setNotes(
          snap.docs
            .map((d) => {
              const x = d.data();
              return { ...(x as HrNote), id: d.id, createdAt: iso(x.createdAt) };
            })
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        ),
      () => setNotes([]),
    );
  }, [memberId]);
  return notes;
}

export async function addHrNote(memberId: string, text: string, author: { id: string; name: string }) {
  await setDoc(doc(collection(db, "hrNotes")), {
    memberId,
    text: text.trim().slice(0, 2000),
    authorId: author.id,
    authorName: author.name,
    createdAt: serverTimestamp(),
  });
}

export async function deleteHrNote(id: string) {
  await deleteDoc(doc(db, "hrNotes", id));
}

/** HR's overview data: every member sponsor with the company details removed, shaped like a Sponsor. */
export function useHrRecords() {
  const [items, setItems] = useState<Sponsor[]>(() => cached<Sponsor[]>("hrRecords") ?? []);
  const [loading, setLoading] = useState(() => !cache.has("hrRecords"));
  useEffect(
    () =>
      onSnapshot(
        doc(db, "hrStats", "records"),
        (snap) => {
          const raw = (snap.data()?.items as HrRecord[] | undefined) ?? [];
          const list = raw.map(
            (r): Sponsor => ({
              id: r.id,
              ownerId: r.ownerId,
              ownerName: r.ownerName,
              name: "",
              partnerType: r.partnerType as Sponsor["partnerType"],
              status: r.status as SponsorStatus,
              approved: r.approved,
              points: 0,
              facebook: "",
              instagram: "",
              linkedin: "",
              phone: "",
              email: "",
              website: "",
              description: "",
              createdAt: r.createdAt || undefined,
              updatedAt: r.updatedAt || r.createdAt,
              statusHistory: r.statusHistory.map((h) => ({ status: h.status as SponsorStatus, by: r.ownerId, at: h.at })),
              refusal: r.refusalCategory ? { category: r.refusalCategory as RefusalCategory, details: "", memberSelfAssessment: "" } : null,
            }),
          );
          cache.set("hrRecords", list);
          setItems(list);
          setLoading(false);
        },
        () => setLoading(false),
      ),
    [],
  );
  return { sponsors: items, loading };
}

/** Same company someone already logged: the server decides what's saved and gives half the points. */
export async function logSharedFind(existingId: string, draft: NewSponsor) {
  const { auth } = await import("./client");
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error("Sign in again to continue.");
  const res = await fetch("/api/sponsors/shared", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ existingId, draft }),
  });
  const j = (await res.json().catch(() => ({}))) as { error?: string; outcome?: "store" | "phone" | "credit"; points?: number; id?: string | null; name?: string };
  if (!res.ok || !j.outcome) throw new Error(j.error ?? `Couldn't save (${res.status}).`);
  if (j.id) void requestAnalysis(j.id);
  return j as { outcome: "store" | "phone" | "credit"; points: number; id: string | null; name: string };
}
