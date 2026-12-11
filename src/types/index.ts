/** Which events a sponsor fits: the kids event now, or other events later. */
export type EventTag = "kids" | "upcoming";

export type PartnerType = "Fund" | "Catering" | "Host" | "Courses" | "Technical" | "Logistics";

export type SponsorStatus =
  | "not_contacted"
  | "contacted"
  | "no_reply"
  | "replied"
  | "follow_up"
  | "refused"
  | "accepted"
  | "closed";

export type RefusalCategory =
  | "no_budget"
  | "bad_timing"
  | "not_our_field"
  | "need_more_reach_data"
  | "already_sponsoring_others"
  | "weak_proposal"
  | "no_decision_maker"
  | "other";

export type Refusal = {
  category: RefusalCategory;
  details: string;
  memberSelfAssessment: string;
};

export type DuplicateField = "email" | "phone" | "website" | "facebook" | "instagram" | "linkedin";

export type DuplicateFlag = {
  matchId?: string | null;
  matchName?: string | null;
  matchedOn?: DuplicateField[];
  reason: string;
  byAi: boolean;
};

export type Sponsor = {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  partnerType: PartnerType;
  /** Events this company suits. Missing on entries logged before the field existed. */
  events?: EventTag[];
  facebook: string;
  instagram: string;
  linkedin: string;
  phone: string;
  email: string;
  /** Data check: who confirmed this entry is correct, and when (ISO). Null when not checked. */
  checkedBy?: string | null;
  /** Data check: which of the four checks this company (omar, basmala, shehab, taher). */
  reviewer?: string | null;
  checkedByName?: string | null;
  checkedAt?: string | null;
  /** The person behind the email or phone. Emails greet them by name instead of the company. */
  contactName?: string;
  website: string;
  description: string;
  /** What the company is struggling with or missing; the AI builds the email's hook from it. */
  painPoint?: string;
  /** Background AI research (JSON), the pain point it was based on, and when it ran. */
  aiBrief?: string;
  aiBriefPain?: string;
  aiBriefAt?: unknown;
  /** The AI's data check opinion (JSON), the details it looked at, and when. See src/lib/ai-check.ts. */
  aiCheck?: string | null;
  aiCheckFor?: string | null;
  aiCheckAt?: string | null;
  status: SponsorStatus;
  refusal: Refusal | null;
  approved: boolean;
  points: number;
  reviewed?: boolean;
  /** Why this entry is waiting for an admin: the likely duplicate and the reason. */
  duplicateFlag?: DuplicateFlag | null;
  /** Set when this is a second find of a company someone already logged: the first entry's id. Gives half the data points. */
  sharedFrom?: string | null;
  /** A half-point credit for finding a company that's already on the site with nothing new to save. Never shown in lists. */
  creditOnly?: boolean;
  /** A repeat an admin removed: a hidden entry worth REPEAT_PENALTY points. */
  penalty?: boolean;
  /** A manual points correction by an admin (positive or negative). Hidden, points only. */
  adjustment?: number | null;
  statusHistory?: { status: SponsorStatus; by: string; at?: unknown }[];
  createdAt?: string;
  updatedAt: string;
};

export type Member = {
  id: string;
  name: string;
  email: string;
  role: "member" | "admin" | "hr";
  color: string;
  photoURL?: string | null;
  /** Shown in email signatures, e.g. "Head of Fundraising". */
  position?: string;
  phone?: string;
  /** Email sponsors see in the signature and reply to. Empty means the sign-in email. */
  contactEmail?: string;
  /** false while waiting for an admin; missing on accounts created before approvals existed */
  approved?: boolean;
  rejected?: boolean;
};
