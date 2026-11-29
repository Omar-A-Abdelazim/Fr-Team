import type { DuplicateField, Sponsor } from "@/types";

const FREE_MAIL_DOMAINS = /^(gmail|yahoo|hotmail|outlook|icloud|live|msn|ymail|protonmail|proton|aol|me)\./;
const SOCIAL_ROOT_HOSTS = new Set(["facebook.com", "fb.com", "instagram.com", "instagr.am", "linkedin.com"]);

export const DUPLICATE_FIELD_LABEL: Record<DuplicateField, string> = {
  email: "email",
  phone: "phone",
  website: "website",
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
};

export function normalizeEmail(value: string): string {
  const v = value.trim().toLowerCase();
  return v.includes("@") ? v : "";
}

export function normalizePhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.length < 8) return "";
  return digits.slice(-9);
}

export function domainOf(value: string): string {
  const v = value.trim().toLowerCase();
  if (!v) return "";
  const at = v.split("@")[1];
  const host = (at ?? v)
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split(/[/?#]/)[0];
  return host.includes(".") ? host : "";
}

export function normalizeWebsiteDomain(value: string): string {
  const d = domainOf(value);
  if (!d || FREE_MAIL_DOMAINS.test(d) || SOCIAL_ROOT_HOSTS.has(d)) return "";
  return d;
}

export function normalizeSocial(value: string, platform?: "facebook" | "instagram" | "linkedin"): string {
  let v = value.trim().toLowerCase();
  if (!v) return "";
  if (platform === "instagram") {
    if (v.startsWith("@")) {
      const handle = v.slice(1).split(/[/?#]/)[0];
      return handle ? `instagram.com/${handle}` : "";
    }
    if (!v.includes("/") && !v.includes(".")) {
      return `instagram.com/${v}`;
    }
  }
  v = v
    .replace(/^https?:\/\//, "")
    .replace(/^(www\.|m\.|mobile\.|web\.)+/, "")
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "");
  if (v.startsWith("fb.com/")) v = `facebook.com/${v.slice(7)}`;
  if (v.startsWith("instagr.am/")) v = `instagram.com/${v.slice(11)}`;
  if (!v || SOCIAL_ROOT_HOSTS.has(v)) return "";
  return v;
}

export type DuplicateInput = {
  email: string;
  phone: string;
  website: string;
  facebook: string;
  instagram: string;
  linkedin: string;
};

export type DuplicateMatch = {
  sponsor: Sponsor;
  matchedOn: DuplicateField[];
};

function companyDomain(s: Pick<DuplicateInput, "website" | "email">): string {
  return normalizeWebsiteDomain(s.website) || normalizeWebsiteDomain(s.email);
}

/**
 * Contact-only duplicate check. Never compares company names.
 * Returns every existing sponsor that shares at least one normalized contact field.
 */
export function findDuplicates(input: DuplicateInput, pool: Sponsor[], excludeId?: string): DuplicateMatch[] {
  const email = normalizeEmail(input.email);
  const phone = normalizePhone(input.phone);
  const domain = companyDomain(input);
  const fb = normalizeSocial(input.facebook, "facebook");
  const ig = normalizeSocial(input.instagram, "instagram");
  const li = normalizeSocial(input.linkedin, "linkedin");

  if (!email && !phone && !domain && !fb && !ig && !li) return [];

  const matches: DuplicateMatch[] = [];
  for (const s of pool) {
    if (excludeId && s.id === excludeId) continue;
    const matchedOn: DuplicateField[] = [];
    if (email && normalizeEmail(s.email ?? "") === email) matchedOn.push("email");
    if (phone && normalizePhone(s.phone ?? "") === phone) matchedOn.push("phone");
    if (domain && companyDomain({ website: s.website ?? "", email: s.email ?? "" }) === domain) matchedOn.push("website");
    if (fb && normalizeSocial(s.facebook ?? "", "facebook") === fb) matchedOn.push("facebook");
    if (ig && normalizeSocial(s.instagram ?? "", "instagram") === ig) matchedOn.push("instagram");
    if (li && normalizeSocial(s.linkedin ?? "", "linkedin") === li) matchedOn.push("linkedin");
    if (matchedOn.length > 0) matches.push({ sponsor: s, matchedOn });
  }
  return matches;
}

export function formatMatchedFields(fields?: DuplicateField[]): string {
  if (!fields || fields.length === 0) return "";
  return fields.map((f) => DUPLICATE_FIELD_LABEL[f]).join(", ");
}
