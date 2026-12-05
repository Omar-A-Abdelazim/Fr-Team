import { connection } from "next/server";
import { json } from "@/lib/server/auth";
import { loadRecipients, mailCaller } from "@/lib/server/team-mail-server";

export const maxDuration = 60;

export async function GET(req: Request) {
  await connection();
  const auth = await mailCaller(req);
  if (auth instanceof Response) return auth;
  try {
    return json({ recipients: await loadRecipients(auth.token) });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Couldn't load the team." }, 502);
  }
}
