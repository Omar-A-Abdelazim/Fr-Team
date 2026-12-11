// What is on the updated site but not on the live one yet, in plain words.
// Cleared (set back to []) in the same step that moves the changes to the live site.

export type PendingChange = { title: string; detail?: string };

export const PENDING: PendingChange[] = [
  {
    title: "New entries suggests an answer",
    detail: "On a possible duplicate, the yellow box now says what fits best and why: Repeat when the same person logged both, Same when the name or the company link matches someone else's entry, Different when only the contact details match. That button gets a ring. You still pick.",
  },
  {
    title: "Deadline team mails open on people who are behind",
    detail: "In Team mails, deadline mails now start with \"Show only people behind\" ticked, so you see who needs the reminder. Untick it to see everyone.",
  },
  {
    title: "Bigger buttons on phones",
    detail: "On touch screens, the small buttons in My sponsors, New entries, Data check and Team mails are now at least finger size (44px). On a computer nothing changes.",
  },
  {
    title: "AI opinion in Data check",
    detail: "Every new company now gets a quick AI look as soon as it's logged. In Data check a yellow \"Worth a second look\" box lists what seems off: Facebook groups, personal LinkedIn profiles or post links instead of the company page, a company that doesn't fit its type or event (like adult courses for the kids event), and so on. Link problems show right away without the AI. Older companies have an \"Ask the AI to look at it\" button, and once this is on the live site the AI also goes through them on its own, 3 at a time with pauses, so it doesn't use up the quota for email research. It's only advice: it never deletes or changes points, and if the AI is busy nothing shows.",
  },
];
