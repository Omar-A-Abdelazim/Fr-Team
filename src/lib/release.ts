// Two copies of the site run side by side: the live one everyone uses, and the updated one (the "staging" branch)
// where new work is checked first. Both use the same data. Changes move to the live site only after Omar approves.

export const LIVE_HOST = "fr-team.vercel.app";
export const LIVE_URL = `https://${LIVE_HOST}`;
/** Stable address of the updated site (Vercel gives every branch its own). */
export const STAGING_URL = process.env.NEXT_PUBLIC_STAGING_URL ?? "https://fr-team-git-staging-ieee-games-projects.vercel.app";
/** Only these accounts see the "Updated website" button on the live site. */
export const RELEASE_OWNERS = ["omarahmedabdelazim2005@gmail.com"];

export const isReleaseOwner = (email?: string | null) => RELEASE_OWNERS.includes((email ?? "").trim().toLowerCase());
