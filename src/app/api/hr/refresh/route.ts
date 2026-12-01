import { connection } from "next/server";
import { getCaller, isFail, json } from "@/lib/server/auth";
import { serviceAccountReady, serviceToken } from "@/lib/server/gcp";
import { hrStatsAge, saveHrStats } from "@/lib/server/hr-stats";
import { canViewHr } from "@/lib/hr";

// HR (or an admin) asks for fresh numbers. Rebuilt at most once a minute; cron also rebuilds every 5 minutes.

export const maxDuration = 60;

export async function POST(req: Request) {
  await connection();
  const me = await getCaller(req, { hr: true });
  if (isFail(me)) return json({ error: me.error }, me.status);
  if (!canViewHr(me)) return json({ error: "HR view isn't open for your account." }, 403);
  if (!serviceAccountReady()) return json({ error: "The server isn't set up to build stats yet." }, 503);
  const token = await serviceToken();
  if (Date.now() - (await hrStatsAge(token)) < 60_000) return json({ ok: true, fresh: true });
  try {
    const stats = await saveHrStats(token);
    return json({ ok: true, members: stats.members.length });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Couldn't build the stats." }, 502);
  }
}
