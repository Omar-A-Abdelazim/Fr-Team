// What is on the updated site but not on the live one yet, in plain words.
// Cleared (set back to []) in the same step that moves the changes to the live site.

export type PendingChange = { title: string; detail?: string };

export const PENDING: PendingChange[] = [
  {
    title: "Admin menu in groups",
    detail: "The admin side menu now has small headings: Daily work (New entries, Data check, All sponsors), Communication (Email composer, Team mails, Templates), Tracking (Ratings, Refusal insights) and Team (Accounts).",
  },
  {
    title: "Counts in the menu",
    detail: "New entries shows how many entries are waiting for a look, and Data check shows how many of your companies are left to tick. The number goes away at zero.",
  },
  {
    title: "Contact details on New entries",
    detail: "Each card under New entries now shows the contact name, email and phone that were entered, or says \"No contact details entered\" in yellow when there are none.",
  },
  {
    title: "Data check moves to the next company",
    detail: "After you tick a company in Data check, the next company to check is selected and scrolled into view, so you can keep going (with the keyboard too: Space ticks it).",
  },
];
