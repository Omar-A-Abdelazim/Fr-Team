// What is on the updated site but not on the live one yet, in plain words.
// Cleared (set back to []) in the same step that moves the changes to the live site.

export type PendingChange = { title: string; detail?: string };

export const PENDING: PendingChange[] = [
  { title: "Updated website preview", detail: "This bar and the button on the live site, so new work can be checked before everyone sees it." },
];
