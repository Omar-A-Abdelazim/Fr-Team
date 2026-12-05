import { normalizeEmail, normalizePhone } from "@/lib/duplicates";
import { collectPointsFor } from "@/lib/scoring";
import type { PartnerType, Sponsor } from "@/types";

/**
 * What happens when someone logs a company that's already on the site and says it's the same company.
 * - "store":  they bring a different email. Saved as their own entry (they can email it), one point less.
 * - "phone":  same email, but a phone number the first entry doesn't have. The number is added to the first entry;
 *             they get the points (one less) and nothing is saved for them.
 * - "credit": nothing new. The points (one less), nothing saved, nothing changed.
 */
export type SharedOutcome = "store" | "phone" | "credit";

type Contact = { email: string; phone: string };

function phonesOf(value: string) {
  return value
    .split(/[\/,;|]| - /)
    .map(normalizePhone)
    .filter(Boolean);
}

export function sharedOutcome(found: Contact, existing: Pick<Sponsor, "email" | "phone">): SharedOutcome {
  const email = normalizeEmail(found.email);
  if (email && email !== normalizeEmail(existing.email ?? "")) return "store";
  const known = new Set(phonesOf(existing.phone ?? ""));
  const newPhone = phonesOf(found.phone).find((p) => !known.has(p));
  return newPhone ? "phone" : "credit";
}

/** One point less than a new company of this type (never below 1). */
export const sharedPoints = (type: PartnerType) => collectPointsFor(type, true);

export const SHARED_TEXT: Record<SharedOutcome, string> = {
  store: "Your email is different, so it's saved as yours and you can email it.",
  phone: "Same email, new phone. The phone is added to the first entry for its owner. Nothing is saved for you.",
  credit: "Nothing new to save, so nothing changes. You still get the points for the search.",
};

/** Every same-company find waits in the admins' New entries queue, so they can delete it if it doesn't make sense. */
export function sharedReason(outcome: SharedOutcome, who: string, firstOwner: string) {
  const what = outcome === "store" ? "saved with a different email" : outcome === "phone" ? "added a new phone to the first entry" : "nothing new, points only";
  return `${who} found a company ${firstOwner} already logged (${what}). Delete it if it doesn't make sense.`;
}
