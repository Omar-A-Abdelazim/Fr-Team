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
    detail: "The AI looks at every company on its own, no button: new ones as soon as they're logged, and older ones one by one while Data check is open (and from the scheduled job on the live site after you approve). It only flags what matters for filtering: a link that's a group, a person's profile or a post instead of the company page, a website or email of another company, no way to reach them, or a company that doesn't fit its type or event (like adult courses for the kids event). Small stuff like the contact name or extra bits in a working link is ignored. When nothing is wrong it says \"Looks fine\". It's only advice: it never deletes or changes points.",
  },
  {
    title: "Every company shows where the AI stands",
    detail: "No company is left blank anymore. Each one says \"Looks fine\", shows the yellow box, says the AI is checking it now, says it's still in the queue, or says why the AI couldn't check it, with a Try again button. The top line shows which company it's on now and roughly how many minutes are left. If the AI's free limit runs out, it says so and tries again by itself every 5 minutes while the page is open, instead of stopping quietly.",
  },
];
