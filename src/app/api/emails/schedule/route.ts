import { FIRESTORE, getCaller, isFail, json } from "@/lib/server/auth";
import { fieldsOf } from "@/lib/server/gcp";
import { blobUrlOk, mailReady, validEmail } from "@/lib/server/mailer";

export const maxDuration = 60;

const MAX_ITEMS = 50;
const MIN_AHEAD_MS = 2 * 60 * 1000;
const MAX_AHEAD_MS = 30 * 24 * 3600 * 1000;

/**
 * Saves a batch of approved emails to be sent later by /api/cron/dispatch.
 * Written with the member's own token, so Firestore rules check ownership.
 */
export async function POST(req: Request) {
  try {
    const me = await getCaller(req);
    if (isFail(me)) return json({ error: me.error }, me.status);
    if (!mailReady()) return json({ error: "Sending from the site isn't set up yet." }, 503);

    const b = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
    const sendAt = new Date(typeof b.sendAt === "string" ? b.sendAt : NaN);
    if (isNaN(sendAt.getTime())) return json({ error: "Pick a date and time." }, 400);
    const ahead = sendAt.getTime() - Date.now();
    if (ahead < MIN_AHEAD_MS) return json({ error: "Pick a time at least a few minutes from now." }, 400);
    if (ahead > MAX_AHEAD_MS) return json({ error: "You can schedule up to 30 days ahead." }, 400);

    const items = Array.isArray(b.items) ? b.items : [];
    if (items.length === 0) return json({ error: "There's nothing to schedule." }, 400);
    if (items.length > MAX_ITEMS) return json({ error: `Schedule up to ${MAX_ITEMS} emails at a time.` }, 400);

    const attachments: { filename: string; url: string }[] = [];
    for (const a of Array.isArray(b.attachments) ? b.attachments.slice(0, 5) : []) {
      const o = (a ?? {}) as Record<string, unknown>;
      const filename = typeof o.filename === "string" ? o.filename.replace(/[\\/\r\n]/g, "_").slice(0, 120) : "";
      if (!filename) continue;
      if (typeof o.url !== "string" || !blobUrlOk(o.url)) {
        return json({ error: "Scheduled emails need files uploaded to FR Hub storage. Remove the file and add it again." }, 400);
      }
      attachments.push({ filename, url: o.url });
    }

    // Check every recipient is one of the member's own sponsors.
    const clean: { to: string; subject: string; body: string; company: string; sponsorId: string }[] = [];
    for (const it of items) {
      const o = (it ?? {}) as Record<string, unknown>;
      const to = typeof o.to === "string" ? o.to.trim() : "";
      const subject = typeof o.subject === "string" ? o.subject.trim() : "";
      const body = typeof o.body === "string" ? o.body.trim() : "";
      const company = typeof o.company === "string" ? o.company.trim().slice(0, 120) : "";
      const sponsorId = typeof o.sponsorId === "string" ? o.sponsorId.slice(0, 64) : "";
      if (!validEmail(to)) return json({ error: `The email for ${company || "a recipient"} doesn't look valid.` }, 400);
      if (!subject || subject.length > 200 || !body || body.length > 20000) {
        return json({ error: `The email to ${company || to} needs a subject and a body.` }, 400);
      }
      if (!sponsorId) return json({ error: "Every email must go to one of your own sponsors." }, 400);
      const sp = await fetch(`${FIRESTORE}/sponsors/${encodeURIComponent(sponsorId)}`, {
        headers: { Authorization: `Bearer ${me.token}` },
      });
      const owner = sp.ok
        ? ((await sp.json()) as { fields?: { ownerId?: { stringValue?: string } } }).fields?.ownerId?.stringValue
        : undefined;
      if (owner !== me.uid) return json({ error: `You can only email sponsors you logged yourself (${company || to}).` }, 403);
      clean.push({ to, subject, body, company, sponsorId });
    }

    const batchId = crypto.randomUUID();
    const writes = clean.map((c) => ({
      update: {
        name: `${FIRESTORE.replace("https://firestore.googleapis.com/v1/", "")}/scheduledEmails/${crypto.randomUUID()}`,
        fields: fieldsOf({
          ...c,
          senderId: me.uid,
          senderName: me.name,
          senderEmail: me.replyEmail,
          attachments,
          sendAt,
          status: "scheduled",
          batchId,
          createdAt: new Date(),
        }),
      },
      currentDocument: { exists: false },
    }));
    const res = await fetch(`${FIRESTORE}:commit`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${me.token}` },
      body: JSON.stringify({ writes }),
    });
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 200);
      return json(
        {
          error: res.status === 403 ? "Saving was blocked. Ask the FR Head to publish the latest Firestore rules." : `Couldn't save the schedule (${res.status}). ${detail}`,
        },
        502,
      );
    }
    return json({ ok: true, batchId, count: clean.length, sendAt: sendAt.toISOString() });
  } catch (e) {
    return json({ error: `Server error: ${(e as Error).message}`.slice(0, 240) }, 500);
  }
}
