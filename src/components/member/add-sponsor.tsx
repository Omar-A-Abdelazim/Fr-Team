"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { useState } from "react";
import { DuplicateCompareDialog, type CompareMatch } from "@/components/sponsors/duplicate-compare-dialog";
import { EVENT_META, EVENT_TAGS, PAIN_PRESETS, REFUSAL_LABELS, STATUS_META, STATUSES, TYPE_COLOR } from "@/lib/constants";
import { findDuplicates, formatMatchedFields } from "@/lib/duplicates";
import { logSharedFind, setPainPoint, type SponsorPatch } from "@/lib/firebase/data";
import { SHARED_TEXT, sharedOutcome, sharedPoints } from "@/lib/shared-find";
import { toast } from "sonner";
import { GROUP_LABEL, GROUP_OF, PARTNER_GROUPS } from "@/lib/scoring";
import type { DuplicateFlag, EventTag, PartnerType, RefusalCategory, Sponsor, SponsorStatus } from "@/types";
import { cn } from "@/lib/utils";
import { useScrollLock } from "@/lib/use-scroll-lock";

export type SponsorDraft = Pick<
  Sponsor,
  "name" | "partnerType" | "website" | "email" | "phone" | "facebook" | "instagram" | "linkedin" | "description" | "contactName"
> & { painPoint?: string; events: EventTag[] };

const EMPTY: SponsorDraft = {
  name: "",
  partnerType: "Fund",
  events: [],
  website: "",
  email: "",
  phone: "",
  contactName: "",
  facebook: "",
  instagram: "",
  linkedin: "",
  description: "",
};

const STEPS = ["Pain point", "Company", "Contacts", "Context"] as const;
const EDIT_STEPS = ["Company", "Contacts", "Context"] as const;

/** Selected chips joined with "; ", then the member's own details. */
function joinPain(chips: string[], details: string) {
  const t = details.trim();
  return [...chips, ...(t ? [t] : [])].join("; ");
}

function PainPointField({
  chips,
  details,
  onChips,
  onDetails,
}: {
  chips: string[];
  details: string;
  onChips: (c: string[]) => void;
  onDetails: (d: string) => void;
}) {
  return (
    <fieldset>
      <legend className="text-sm font-medium">What are they struggling with?</legend>
      <p id="pain-help" className="mb-3 mt-1 text-xs text-muted">
        Their pain point or gap. The AI builds the email&apos;s hook from it.
      </p>
      <div className="mb-3 flex flex-wrap gap-2">
        {PAIN_PRESETS.map((p) => {
          const on = chips.includes(p);
          return (
            <button
              key={p}
              type="button"
              aria-pressed={on}
              onClick={() => onChips(on ? chips.filter((c) => c !== p) : [...chips, p])}
              className={cn(
                "min-h-9 rounded-full border px-3 py-1.5 text-left text-xs font-medium transition-colors duration-150",
                on ? "border-transparent bg-gold text-[#071a33]" : "border-line text-muted hover:text-fg",
              )}
            >
              {p}
            </button>
          );
        })}
      </div>
      <label className="block">
        <span className="mb-1.5 block text-xs font-medium text-muted">Details, in your own words (Arabic or English)</span>
        <textarea
          dir="auto"
          rows={3}
          value={details}
          aria-describedby="pain-help"
          onChange={(e) => onDetails(e.target.value)}
          className="w-full rounded-xl border border-line bg-bg p-3.5 outline-none focus:border-sky"
        />
      </label>
    </fieldset>
  );
}

/** Which events the company suits. Pick one or both. */
function EventField({ value, onChange }: { value: EventTag[]; onChange: (v: EventTag[]) => void }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium">Good for which event?</legend>
      <p className="mb-2 mt-1 text-xs text-muted">Pick one or both. Catering, for example, fits the kids event and later events too.</p>
      <div className="flex flex-wrap gap-2">
        {EVENT_TAGS.map((t) => {
          const on = value.includes(t);
          return (
            <button
              key={t}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((x) => x !== t) : [...value, t])}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors duration-150",
                on ? "border-transparent bg-sky text-[#071a33]" : "border-line text-muted hover:text-fg",
              )}
            >
              {EVENT_META[t].label}
            </button>
          );
        })}
      </div>
      {value.length === 0 && <p className="mt-2 text-xs text-coral">Pick at least one event to save.</p>}
    </fieldset>
  );
}

function Input({
  label,
  value,
  onChange,
  type = "text",
  hint,
  dir,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  hint?: string;
  dir?: "auto";
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <input
        type={type}
        dir={dir}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full rounded-xl border border-line bg-bg px-3.5 outline-none transition-colors duration-150 focus:border-sky"
      />
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function AddSponsor({
  open,
  onClose,
  onSave,
  pool,
  ownerName = "Member",
  ownerId,
  onShared,
}: {
  open: boolean;
  onClose: () => void;
  onSave: (d: SponsorDraft, flag?: DuplicateFlag | null) => Promise<boolean>;
  pool: Sponsor[];
  ownerName?: string;
  ownerId?: string;
  /** Called after a same-company find was saved, so the page can react. */
  onShared?: (r: { outcome: "store" | "phone" | "credit"; points: number; name: string }) => void;
}) {
  const [d, setD] = useState<SponsorDraft>(EMPTY);
  const [chips, setChips] = useState<string[]>([]);
  const [details, setDetails] = useState("");
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [matches, setMatches] = useState<CompareMatch[]>([]);
  const reduce = !!useReducedMotion();
  useScrollLock(open);
  const set = <K extends keyof SponsorDraft>(k: K) => (v: SponsorDraft[K]) => setD((p) => ({ ...p, [k]: v }));

  function close() {
    onClose();
    setTimeout(() => {
      setD(EMPTY);
      setChips([]);
      setDetails("");
      setStep(0);
      setMatches([]);
    }, 200);
  }

  async function save(flag: DuplicateFlag | null) {
    setSaving(true);
    const ok = await onSave({ ...d, painPoint: joinPain(chips, details) }, flag);
    setSaving(false);
    if (ok) close();
  }

  function submit() {
    const found = findDuplicates(d, pool);
    if (found.length > 0) {
      setMatches(
        found.map((m) => ({
          existing: m.sponsor,
          existingLabel: `Logged by ${m.sponsor.ownerName}`,
          matchedOn: m.matchedOn,
        })),
      );
      return;
    }
    void save(null);
  }

  const canNext = step === 1 ? d.name.trim().length > 1 && d.events.length > 0 : true;

  return (
    <>
      <AnimatePresence>
        {open && (
          <>
            <motion.div
              className="fixed inset-0 z-50 bg-[#071a33]/60 backdrop-blur-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={close}
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-labelledby="add-title"
              className="fixed right-0 top-0 z-50 flex h-dvh w-full max-w-md flex-col border-l border-line bg-raised"
              initial={reduce ? { opacity: 0 } : { x: "100%" }}
              animate={reduce ? { opacity: 1 } : { x: 0 }}
              exit={reduce ? { opacity: 0 } : { x: "100%" }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            >
              <header className="flex items-center justify-between border-b border-line px-6 py-5">
                <h2 id="add-title" className="font-display text-xl font-bold">
                  Log a sponsor
                </h2>
                <button type="button" onClick={close} aria-label="Close" className="grid size-9 place-items-center rounded-full hover:bg-fg/5">
                  <X className="size-4" />
                </button>
              </header>

              <ol className="flex gap-2 px-6 pt-5">
                {STEPS.map((s, i) => (
                  <li key={s} className="flex-1">
                    <div className="h-1.5 overflow-hidden rounded-full bg-line">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-r from-sky to-gold"
                        animate={{ scaleX: i <= step ? 1 : 0 }}
                        style={{ originX: 0 }}
                        transition={{ duration: 0.3 }}
                      />
                    </div>
                    <span className={cn("mt-1.5 block text-xs", i === step ? "font-semibold" : "text-muted")}>{s}</span>
                  </li>
                ))}
              </ol>

              <div className="flex-1 overflow-y-auto min-h-0 overscroll-contain px-6 py-6">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={step}
                    initial={reduce ? { opacity: 0 } : { opacity: 0, x: 16 }}
                    animate={reduce ? { opacity: 1 } : { opacity: 1, x: 0 }}
                    exit={reduce ? { opacity: 0 } : { opacity: 0, x: -16 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-5"
                  >
                    {step === 0 && <PainPointField chips={chips} details={details} onChips={setChips} onDetails={setDetails} />}
                    {step === 1 && (
                      <>
                        <Input label="Company name" value={d.name} onChange={set("name")} dir="auto" />
                        <Input label="Website" value={d.website} onChange={set("website")} hint="We check contact details for duplicates." />
                        <fieldset>
                          <legend className="mb-2 text-sm font-medium">Type of partner</legend>
                          <div className="flex flex-wrap gap-2">
                            {PARTNER_GROUPS.map((g) => (
                              <button
                                key={g}
                                type="button"
                                onClick={() => set("partnerType")(g)}
                                className={cn(
                                  "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors duration-150",
                                  d.partnerType === g ? "border-transparent text-[#071a33]" : "border-line text-muted hover:text-fg",
                                )}
                                style={d.partnerType === g ? { background: TYPE_COLOR[g] } : undefined}
                              >
                                {GROUP_LABEL[g]}
                              </button>
                            ))}
                          </div>
                        </fieldset>
                        <EventField value={d.events} onChange={set("events")} />
                      </>
                    )}
                    {step === 2 && (
                      <>
                        <Input label="Contact person" value={d.contactName ?? ""} onChange={set("contactName")} hint="Who the email or phone belongs to. Emails greet them by name." />
                        <Input label="Email" type="email" value={d.email} onChange={set("email")} />
                        <Input label="Phone" type="tel" value={d.phone} onChange={set("phone")} />
                        <Input label="LinkedIn" value={d.linkedin} onChange={set("linkedin")} />
                        <Input label="Facebook" value={d.facebook} onChange={set("facebook")} />
                        <Input label="Instagram" value={d.instagram} onChange={set("instagram")} hint="Handle or profile URL" />
                      </>
                    )}
                    {step === 3 && (
                      <label className="block">
                        <span className="mb-1.5 block text-sm font-medium">What have they sponsored before?</span>
                        <textarea
                          dir="auto"
                          rows={5}
                          value={d.description}
                          onChange={(e) => set("description")(e.target.value)}
                          className="w-full rounded-xl border border-line bg-bg p-3.5 outline-none focus:border-sky"
                        />
                        <span className="mt-1 block text-xs text-muted">Events, student activities, links you found.</span>
                      </label>
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>

              <footer className="flex gap-3 border-t border-line px-6 py-4">
                {step > 0 && (
                  <button
                    type="button"
                    onClick={() => setStep((s) => s - 1)}
                    className="h-11 rounded-xl border border-line px-5 font-semibold hover:bg-fg/5"
                  >
                    Back
                  </button>
                )}
                <button
                  type="button"
                  disabled={!canNext || saving}
                  onClick={() => {
                    if (step < STEPS.length - 1) return setStep((s) => s + 1);
                    submit();
                  }}
                  className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-gold font-semibold text-[#071a33] transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {step < STEPS.length - 1 ? "Next" : saving ? "Saving…" : "Save sponsor"}
                </button>
              </footer>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <DuplicateCompareDialog
        key={matches.map((m) => m.existing?.id ?? "").join(",")}
        open={open && matches.length > 0}
        candidate={{
          name: d.name.trim(),
          partnerType: d.partnerType,
          ownerName,
          status: "not_contacted",
          email: d.email,
          phone: d.phone,
          website: d.website,
          facebook: d.facebook,
          instagram: d.instagram,
          linkedin: d.linkedin,
          description: d.description,
        }}
        matches={matches}
        busy={saving}
        onClose={() => setMatches([])}
        sameCompanyInfo={(m) => {
          if (!m.existing) return { label: "It's the same company", hint: "" };
          if (ownerId && m.existing.ownerId === ownerId)
            return { label: "I already logged it, don't save", hint: "You logged this company before. Logging it twice takes points off, so it won't be saved again." };
          const o = sharedOutcome(d, m.existing);
          return { label: `Same company, +${sharedPoints(m.existing.partnerType)} pts`, hint: `${SHARED_TEXT[o]} Admins check these finds and can remove them.` };
        }}
        onSameCompany={(m) => {
          const ex = m.existing;
          if (!ex?.id || (ownerId && ex.ownerId === ownerId)) {
            setMatches([]);
            close();
            return;
          }
          setSaving(true);
          logSharedFind(ex.id, { ...d, painPoint: joinPain(chips, details) })
            .then((r) => {
              setMatches([]);
              toast.success(`${r.name}: +${r.points} points`, { description: SHARED_TEXT[r.outcome] });
              onShared?.(r);
              close();
            })
            .catch((e) => toast.error(e instanceof Error ? e.message : "Couldn't save. Try again."))
            .finally(() => setSaving(false));
        }}
        onDifferentCompany={(m) => {
          const existing = m.existing;
          const sameText = formatMatchedFields(m.matchedOn);
          void save({
            matchId: existing?.id ?? null,
            matchName: existing?.name ?? null,
            matchedOn: m.matchedOn,
            reason: `${ownerName} said these are different companies${sameText ? ` (same ${sameText})` : ""}`,
            byAi: false,
          });
        }}
      />
    </>
  );
}

/**
 * Edit drawer (same fields as Log a sponsor). Admins also get status & refusal reason;
 * members (`memberMode`) edit the details of their own entries and change status from the card.
 * Mount with `key={sponsor?.id ?? "closed"}` so state initializes cleanly from `sponsor`.
 */
export function EditSponsor({
  sponsor,
  onClose,
  onSave,
  memberMode = false,
}: {
  sponsor: Sponsor | null;
  onClose: () => void;
  onSave: (patch: SponsorPatch) => Promise<boolean>;
  memberMode?: boolean;
}) {
  const [events, setEvents] = useState<EventTag[]>(sponsor?.events ?? []);
  const [name, setName] = useState(sponsor?.name ?? "");
  const [partnerType, setPartnerType] = useState<PartnerType>(sponsor ? GROUP_OF[sponsor.partnerType] : "Fund");
  const [website, setWebsite] = useState(sponsor?.website ?? "");
  const [email, setEmail] = useState(sponsor?.email ?? "");
  const [phone, setPhone] = useState(sponsor?.phone ?? "");
  const [contactName, setContactName] = useState(sponsor?.contactName ?? "");
  const [facebook, setFacebook] = useState(sponsor?.facebook ?? "");
  const [instagram, setInstagram] = useState(sponsor?.instagram ?? "");
  const [linkedin, setLinkedin] = useState(sponsor?.linkedin ?? "");
  const [description, setDescription] = useState(sponsor?.description ?? "");
  const [pChips, setPChips] = useState<string[]>([]);
  const [pDetails, setPDetails] = useState(sponsor?.painPoint ?? "");
  const [status, setStatus] = useState<SponsorStatus>(sponsor?.status ?? "not_contacted");
  const [refusalCat, setRefusalCat] = useState<RefusalCategory | "">(sponsor?.refusal?.category ?? "");
  const [refusalDetails, setRefusalDetails] = useState(sponsor?.refusal?.details ?? "");
  const [refusalSelf, setRefusalSelf] = useState(sponsor?.refusal?.memberSelfAssessment ?? "");
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const reduce = !!useReducedMotion();
  useScrollLock(!!sponsor);

  const valid = name.trim().length > 1 && events.length > 0 && (status !== "refused" || refusalCat !== "");

  async function submit() {
    if (!valid) return;
    setSaving(true);
    const details: SponsorPatch = { name, partnerType, events, website, email, contactName, phone, facebook, instagram, linkedin, description };
    const ok = await onSave(memberMode ? details : {
      name,
      partnerType,
      events,
      website,
      email,
      contactName,
      phone,
      facebook,
      instagram,
      linkedin,
      description,
      status,
      refusal:
        status === "refused" && refusalCat
          ? {
              category: refusalCat,
              details: refusalDetails.trim(),
              memberSelfAssessment: refusalSelf.trim(),
            }
          : null,
    });
    if (ok && sponsor) {
      const next = joinPain(pChips, pDetails);
      if (next !== (sponsor.painPoint ?? "").trim()) await setPainPoint(sponsor.id, next).catch(() => {});
    }
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <AnimatePresence>
      {sponsor && (
        <>
          <motion.div
            className="fixed inset-0 z-50 bg-[#071a33]/60 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => !saving && onClose()}
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-sponsor-title"
            className="fixed right-0 top-0 z-50 flex h-dvh w-full max-w-md flex-col border-l border-line bg-raised"
            initial={reduce ? { opacity: 0 } : { x: "100%" }}
            animate={reduce ? { opacity: 1 } : { x: 0 }}
            exit={reduce ? { opacity: 0 } : { x: "100%" }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          >
            <header className="flex items-center justify-between border-b border-line px-6 py-5">
              <div className="min-w-0">
                <h2 id="edit-sponsor-title" className="truncate font-display text-xl font-bold">
                  Edit {sponsor.name}
                </h2>
                <p className="text-xs text-muted">{memberMode ? "Fix anything you entered wrong" : `Logged by ${sponsor.ownerName}`}</p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                aria-label="Close"
                className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-fg/5 disabled:opacity-40"
              >
                <X className="size-4" />
              </button>
            </header>

            <ol className="flex gap-2 px-6 pt-5">
              {EDIT_STEPS.map((s, i) => (
                <li key={s} className="flex-1">
                  <button
                    type="button"
                    onClick={() => setStep(i)}
                    className="w-full text-left"
                  >
                    <div className="h-1.5 overflow-hidden rounded-full bg-line">
                      <div className={cn("h-full rounded-full bg-gradient-to-r from-sky to-gold transition-all duration-200", i <= step ? "w-full" : "w-0")} />
                    </div>
                    <span className={cn("mt-1.5 block text-xs", i === step ? "font-semibold text-fg" : "text-muted hover:text-fg")}>{s}</span>
                  </button>
                </li>
              ))}
            </ol>

            <div className="flex-1 overflow-y-auto min-h-0 overscroll-contain px-6 py-6">
              <div className="space-y-5">
                {step === 0 && (
                  <>
                    <Input label="Company name" value={name} onChange={setName} dir="auto" />
                    <Input label="Website" value={website} onChange={setWebsite} />
                    <fieldset>
                      <legend className="mb-2 text-sm font-medium">Type of partner</legend>
                      <div className="flex flex-wrap gap-2">
                        {PARTNER_GROUPS.map((g) => (
                          <button
                            key={g}
                            type="button"
                            onClick={() => setPartnerType(g)}
                            className={cn(
                              "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors duration-150",
                              partnerType === g ? "border-transparent text-[#071a33]" : "border-line text-muted hover:text-fg",
                            )}
                            style={partnerType === g ? { background: TYPE_COLOR[g] } : undefined}
                          >
                            {GROUP_LABEL[g]}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                    <EventField value={events} onChange={setEvents} />
                  </>
                )}
                {step === 1 && (
                  <>
                    <Input label="Contact person" value={contactName} onChange={setContactName} hint="Who the email or phone belongs to" />
                    <Input label="Email" type="email" value={email} onChange={setEmail} />
                    <Input label="Phone" type="tel" value={phone} onChange={setPhone} />
                    <Input label="LinkedIn" value={linkedin} onChange={setLinkedin} />
                    <Input label="Facebook" value={facebook} onChange={setFacebook} />
                    <Input label="Instagram" value={instagram} onChange={setInstagram} />
                  </>
                )}
                {step === 2 && (
                  <>
                    <PainPointField chips={pChips} details={pDetails} onChips={setPChips} onDetails={setPDetails} />
                    <label className="block">
                      <span className="mb-1.5 block text-sm font-medium">Notes</span>
                      <textarea
                        dir="auto"
                        rows={4}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        className="w-full rounded-xl border border-line bg-bg p-3.5 outline-none focus:border-sky"
                      />
                    </label>
                    {!memberMode && (<>
                    <label className="block">
                      <span className="mb-1.5 block text-sm font-medium">Status</span>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as SponsorStatus)}
                        className="h-11 w-full rounded-xl border border-line bg-bg px-3.5 text-sm outline-none focus:border-sky"
                      >
                        {STATUSES.map((st) => (
                          <option key={st} value={st} className="bg-raised text-fg">
                            {STATUS_META[st].label}
                          </option>
                        ))}
                      </select>
                    </label>
                    {status === "refused" && (
                      <div className="space-y-4 rounded-2xl border border-coral/30 bg-coral/[0.06] p-4">
                        <fieldset>
                          <legend className="mb-2 text-sm font-medium">Refusal reason</legend>
                          <div className="flex flex-wrap gap-1.5">
                            {(Object.keys(REFUSAL_LABELS) as RefusalCategory[]).map((c) => (
                              <button
                                key={c}
                                type="button"
                                onClick={() => setRefusalCat(c)}
                                className={cn(
                                  "rounded-full border px-3 py-1 text-xs font-medium transition-colors duration-150",
                                  refusalCat === c ? "border-coral bg-coral text-[#071a33]" : "border-line text-muted hover:text-fg",
                                )}
                              >
                                {REFUSAL_LABELS[c]}
                              </button>
                            ))}
                          </div>
                        </fieldset>
                        <label className="block">
                          <span className="mb-1.5 block text-xs font-medium text-muted">What they said</span>
                          <textarea
                            dir="auto"
                            rows={2}
                            value={refusalDetails}
                            onChange={(e) => setRefusalDetails(e.target.value)}
                            className="w-full rounded-xl border border-line bg-bg p-3 text-sm outline-none focus:border-sky"
                          />
                        </label>
                        <label className="block">
                          <span className="mb-1.5 block text-xs font-medium text-muted">Member&apos;s take</span>
                          <textarea
                            dir="auto"
                            rows={2}
                            value={refusalSelf}
                            onChange={(e) => setRefusalSelf(e.target.value)}
                            className="w-full rounded-xl border border-line bg-bg p-3 text-sm outline-none focus:border-sky"
                          />
                        </label>
                      </div>
                    )}
                    </>)}
                  </>
                )}
              </div>
            </div>

            <footer className="flex gap-3 border-t border-line px-6 py-4">
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="h-11 rounded-xl border border-line px-5 font-semibold hover:bg-fg/5 disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!valid || saving}
                onClick={() => void submit()}
                className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-sky font-semibold text-[#071a33] transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
              >
                {saving ? "Saving…" : "Save changes"}
              </button>
            </footer>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
