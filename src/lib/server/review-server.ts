import { FB_PROJECT, getCaller, isFail, json, type Caller } from "@/lib/server/auth";
import { missingServiceEnv, serviceAccountReady, serviceToken } from "@/lib/server/gcp";
import { reviewerOf, type ReviewerKey } from "@/lib/review";

export const API = `https://firestore.googleapis.com/v1/projects/${FB_PROJECT}/databases/(default)/documents`;

/** One of the five data checkers, with a service token for writing. Everyone else is turned away. */
export async function reviewCaller(req: Request): Promise<{ me: Caller; key: ReviewerKey; token: string } | Response> {
  const me = await getCaller(req);
  if (isFail(me)) return json({ error: me.error }, me.status);
  const key = reviewerOf(me);
  if (!key) return json({ error: "Data check is for Omar, Basmala, Shehab, Taher and Nada." }, 403);
  if (!serviceAccountReady()) return json({ error: `The server isn't set up for this yet (missing ${missingServiceEnv().join(" and ")}).` }, 503);
  return { me, key, token: await serviceToken() };
}
