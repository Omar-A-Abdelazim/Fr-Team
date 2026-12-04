import { createHash } from "node:crypto";
import { FB_PROJECT } from "@/lib/server/auth";
import { serviceAccountReady, serviceToken } from "@/lib/server/gcp";
import { mailReady, sendSystemEmail, validEmail } from "@/lib/server/mailer";
import { resetEmail } from "@/lib/server/reset-email";

// Sends FR Hub's own password reset email (designed, from the team Gmail) instead of Firebase's plain one.
// Always answers the same way whether or not the account exists, so nobody can probe for emails.
// One email per address every 2 minutes, so the endpoint can't be used to flood an inbox.

const SITE = process.env.SITE_URL ?? "https://fr-team.vercel.app";
const FS = `https://firestore.googleapis.com/v1/projects/${FB_PROJECT}/databases/(default)/documents`;
const GAP_MS = 2 * 60 * 1000;

export async function POST(req: Request) {
  if (!serviceAccountReady() || !mailReady()) return Response.json({ fallback: true });
  const { email: raw } = (await req.json().catch(() => ({}))) as { email?: string };
  const email = (raw ?? "").trim().toLowerCase();
  if (!validEmail(email)) return Response.json({ error: "Enter a valid email." }, { status: 400 });

  try {
    const token = await serviceToken();
    const auth = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

    // throttle per address
    const key = createHash("sha256").update(email).digest("hex").slice(0, 32);
    const last = await fetch(`${FS}/resetLimits/${key}`, { headers: auth });
    if (last.ok) {
      const at = ((await last.json()) as { fields?: { at?: { timestampValue?: string } } }).fields?.at?.timestampValue;
      if (at && Date.now() - Date.parse(at) < GAP_MS) return Response.json({ ok: true });
    }
    await fetch(`${FS}/resetLimits/${key}`, {
      method: "PATCH",
      headers: auth,
      body: JSON.stringify({ fields: { at: { timestampValue: new Date().toISOString() } } }),
    });

    // ask Firebase Auth for the reset code without sending its own email
    const oob = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${FB_PROJECT}/accounts:sendOobCode`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ requestType: "PASSWORD_RESET", email, returnOobLink: true }),
    });
    if (!oob.ok) {
      const msg = await oob.text();
      if (/EMAIL_NOT_FOUND|USER_NOT_FOUND/.test(msg)) return Response.json({ ok: true });
      console.error("reset oob", oob.status, msg.slice(0, 300));
      return Response.json({ fallback: true });
    }
    const { oobLink } = (await oob.json()) as { oobLink?: string };
    const code = oobLink ? new URL(oobLink).searchParams.get("oobCode") : null;
    if (!code) return Response.json({ fallback: true });

    // first name for the greeting, if the member has a profile
    let name = "";
    const q = await fetch(`${FS}:runQuery`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "users" }],
          where: { fieldFilter: { field: { fieldPath: "email" }, op: "EQUAL", value: { stringValue: email } } },
          limit: 1,
        },
      }),
    });
    if (q.ok) {
      const rows = (await q.json()) as { document?: { fields?: { name?: { stringValue?: string } } } }[];
      name = rows[0]?.document?.fields?.name?.stringValue ?? "";
    }

    const link = `${SITE}/reset-password?oobCode=${encodeURIComponent(code)}`;
    await sendSystemEmail({ to: email, ...resetEmail({ name, email, link, site: SITE }) });
    return Response.json({ ok: true });
  } catch (e) {
    console.error("reset", (e as Error).message);
    return Response.json({ fallback: true });
  }
}
