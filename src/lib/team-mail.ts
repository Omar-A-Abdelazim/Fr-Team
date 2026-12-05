// Team mails: the six emails HR and the admins send to FR members. Shared by the page (preview) and the server (sending),
// so the preview is exactly what lands in the inbox. Pure functions only.

export type Focus = "collect" | "emails";
export type Tone = "info" | "warn" | "urgent";

export type MailField = { key: string; label: string; placeholder?: string; required?: boolean; url?: boolean; default?: string };
export type MailContent = { subject: string; heading: string; body: string; button: string };

export type MailDef = {
  id: string;
  /** made by hand on the page, not built in */
  custom?: boolean;
  title: string;
  /** one line for the card */
  blurb: string;
  goesTo: string;
  emoji: string;
  badge: string;
  tone: Tone;
  /** "all": everyone on the site (members, HR, all admins). "everyone": all members plus Omar and Basmala. "progress": members, picked by how far along they are. */
  audience: "everyone" | "all" | "progress";
  /** progress mails: who counts as behind (unfinished) or as not submitting at all (none) */
  rule?: "unfinished" | "none";
  /** progress mails let the sender pick which task is meant */
  askFocus?: boolean;
  fields: MailField[];
  /** rows shown in the small info card of the email: [label, field key or "focus"] */
  details: [string, string][];
  /** where the button goes: a field holding a link, or a page on the site (depends on the focus when "auto") */
  button: { field: string } | { path: string } | { url: string } | "auto";
  defaults: MailContent;
};

/** Companies logged this month that put a member in the safe zone. */
export const COLLECT_SAFE = 20;
export const COLLECT_TARGET = "20 to 25";

export const FOCUS_LABEL: Record<Focus, string> = { collect: "collecting companies", emails: "scheduling emails" };
export const FOCUS_OPTION: Record<Focus, string> = { collect: "Collecting companies", emails: "Scheduling emails" };

/** Admins who also get the "everyone" mails, with the name written the way they want it. */
export const TEAM_ADMINS: { email: string; name: string; fallbackPosition: string }[] = [
  { email: "omarahmedabdelazim2005@gmail.com", name: "Omar Ahmed Abdelazim", fallbackPosition: "FR Head" },
  { email: "basmala.a.attia@gmail.com", name: "Basmala Attia", fallbackPosition: "FR Team" },
];

/** The two HR members in charge of the team mails. Matched to their accounts by first name; the first name alone is the fallback. */
export const MAIL_HR: { name: string; match: RegExp }[] = [
  { name: "Fatma", match: /^(fatma|fatima|fatema|فاطم)/i },
  { name: "Rawan", match: /^(rawan|rawaan|روان)/i },
];

export const MAIL_DEFS: MailDef[] = [
  {
    id: "new_task",
    title: "New task started",
    blurb: "Tells everyone a new task is live. The button opens FR Hub.",
    goesTo: "All members, Omar and Basmala",
    emoji: "🚀",
    badge: "NEW TASK",
    tone: "info",
    audience: "everyone",
    fields: [
      { key: "task", label: "Task name", placeholder: "Collect companies for January", required: true },
            { key: "deadline", label: "Deadline", placeholder: "Wednesday 10 Dec, 10 PM" },
    ],
    details: [["Task", "task"], ["Deadline", "deadline"]],
    button: { path: "/app" },
    defaults: {
      subject: "New task: {task}",
      heading: "A new task just started",
      body: "A new task has been assigned to the team. Open it below to see what's needed and when it's due.\n\nIf anything is unclear, ask {contacts}.",
      button: "Open the task",
    },
  },
  {
    id: "mails_task",
    title: "Email task started",
    blurb: "The email-writing task is open. Reminds people to schedule.",
    goesTo: "All members, Omar and Basmala",
    emoji: "✉️",
    badge: "EMAIL TASK",
    tone: "info",
    audience: "everyone",
    fields: [{ key: "deadline", label: "Schedule before", placeholder: "Wednesday, 10:00 PM", default: "Wednesday, 10:00 PM", required: true }],
    details: [["Schedule before", "deadline"]],
    button: { path: "/app/emails" },
    defaults: {
      subject: "The email task has started",
      heading: "The email task is open",
      body: "It's time to write your emails to the companies you logged. Schedule them on FR Hub and they go out by themselves at the time you pick, so you don't need to be online.\n\nSchedule them before {deadline}.",
      button: "Open the email composer",
    },
  },
  {
    id: "deadline",
    title: "Deadline reminder",
    blurb: "Reminds people who haven't finished yet.",
    goesTo: "Members who haven't finished (you pick the task)",
    emoji: "⏳",
    badge: "DEADLINE",
    tone: "warn",
    audience: "progress",
    rule: "unfinished",
    askFocus: true,
    fields: [{ key: "deadline", label: "Deadline", placeholder: "Tonight, 10:00 PM", required: true }],
    details: [["Task", "focus"], ["Deadline", "deadline"]],
    button: "auto",
    defaults: {
      subject: "Deadline reminder: {focus}",
      heading: "Deadline reminder",
      body: "The deadline for {focus} is {deadline}. {status}\n\nIf something is stopping you, tell {contacts} as soon as you can.",
      button: "Open FR Hub",
    },
  },
  {
    id: "meeting",
    title: "Meeting invite",
    blurb: "Meeting time and the link to join.",
    goesTo: "Everyone on the site: members, HR and all admins",
    emoji: "📅",
    badge: "MEETING",
    tone: "info",
    audience: "all",
    fields: [
      { key: "when", label: "Date and time", placeholder: "Thursday 11 Dec, 8:00 PM", required: true },
      { key: "link", label: "Meeting link", placeholder: "https://meet.google.com/…", required: true, url: true },
    ],
    details: [["When", "when"]],
    button: { field: "link" },
    defaults: {
      subject: "Team meeting: {when}",
      heading: "Team meeting",
      body: "We're meeting as a team. Please join on time.\n\nCan't make it? Tell {contacts} before the meeting starts.",
      button: "Join the meeting",
    },
  },
  {
    id: "warning",
    title: "Warning: task missing",
    blurb: "A final notice for people who didn't submit anything.",
    goesTo: "Members with nothing submitted (you pick the task)",
    emoji: "🚨",
    badge: "FINAL NOTICE",
    tone: "urgent",
    audience: "progress",
    rule: "none",
    askFocus: true,
    fields: [],
    details: [["Task", "focus"]],
    button: "auto",
    defaults: {
      subject: "Final notice: {focus} is missing",
      heading: "Your work is missing",
      body: "The deadline for {focus} has passed and we haven't seen anything from you. {status}\n\nThis holds the whole team back. Finish it now, or reply to this email and tell us what's going on.",
      button: "Finish it now",
    },
  },
];


// ---- who gets what -----------------------------------------------------------

export type MailRecipient = {
  id: string;
  name: string;
  email: string;
  role: "member" | "admin" | "hr";
  position: string;
  /** companies logged this month */
  logged: number;
  /** emails scheduled and waiting, plus emails already sent this month */
  scheduled: number;
};

/** True when this person still has work left on the task. */
export function isBehind(r: MailRecipient, focus: Focus, rule: "unfinished" | "none") {
  if (r.role !== "member") return false;
  if (focus === "collect") return rule === "none" ? r.logged === 0 : r.logged < COLLECT_SAFE;
  return r.scheduled === 0;
}

/** One sentence about where this person stands, used as {status}. */
export function statusLine(r: Pick<MailRecipient, "logged" | "scheduled">, focus: Focus) {
  if (focus === "collect") {
    if (r.logged === 0) return "You haven't logged any companies yet.";
    const n = `${r.logged} ${r.logged === 1 ? "company" : "companies"}`;
    return r.logged >= COLLECT_SAFE ? `You're at ${n}, which is in the safe zone.` : `You've logged ${n} so far. Aim for ${COLLECT_TARGET} to be safe.`;
  }
  return r.scheduled === 0 ? "You haven't scheduled any emails yet." : `You have ${r.scheduled} ${r.scheduled === 1 ? "email" : "emails"} scheduled.`;
}

// ---- rendering ---------------------------------------------------------------

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export type MailVars = Record<string, string>;

/** Replaces {name}-style tokens. Unknown tokens are left out, so a typo never shows up in an inbox. */
export function fill(text: string, vars: MailVars) {
  return text.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");
}

export type SupportPerson = { name: string; role: string };
export type RenderInput = {
  def: MailDef;
  content: MailContent;
  vars: MailVars;
  /** fields the sender filled in (task, deadline, when, ...) */
  fields: Record<string, string>;
  focus: Focus;
  recipientName: string;
  note: string;
  site: string;
  support: SupportPerson[];
  sender: string;
  /** "auto" follows the reader's phone; "light" and "dark" are for the preview */
  mode?: "auto" | "light" | "dark";
};

export function buttonUrl(def: MailDef, fields: Record<string, string>, focus: Focus, site: string) {
  if (def.button === "auto") return `${site}${focus === "emails" ? "/app/emails" : "/app"}`;
  if ("field" in def.button) return fields[def.button.field] || site;
  if ("url" in def.button) return def.button.url;
  return `${site}${def.button.path}`;
}

export function mailVars(i: { fields: Record<string, string>; focus: Focus; recipient: Pick<MailRecipient, "name" | "logged" | "scheduled">; sender: string }): MailVars {
  return {
    ...i.fields,
    name: i.recipient.name.trim().split(/\s+/)[0] || "there",
    sender: i.sender || "the FR team",
    contacts: CONTACTS,
    focus: FOCUS_LABEL[i.focus],
    status: statusLine(i.recipient, i.focus),
    logged: String(i.recipient.logged),
    scheduled: String(i.recipient.scheduled),
  };
}

const TONE = {
  info: { accent: "#4cc3f2", btnBg: "#ffc934", btnFg: "#071a33", pillBg: "#e3f4fd", pillFg: "#005a87", edge: "#ffc934" },
  warn: { accent: "#f5b83d", btnBg: "#ffc934", btnFg: "#071a33", pillBg: "#fff2cf", pillFg: "#7a5300", edge: "#f5b83d" },
  urgent: { accent: "#e5484d", btnBg: "#dc2626", btnFg: "#ffffff", pillBg: "#fde4e4", pillFg: "#a11d21", edge: "#e5484d" },
} as const;

const FONT = "'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const DARK_CSS = `
 .bg-page{background:#070d18!important}
 .bg-card{background:#0f1a2d!important}
 .tx{color:#eef3fb!important}
 .tx2{color:#b4c1d6!important}
 .tx3{color:#8696ae!important}
 .box{background:#15233a!important;border-color:#26395a!important}
 .rule{border-color:#22334f!important}
 .pill{background:#1b2c49!important;color:#9fd8f5!important}
 .pill-urgent{background:#4a1b1f!important;color:#ffb4b6!important}
 .shadow{box-shadow:none!important}
`;

function plainText(i: RenderInput, subject: string, paragraphs: string[], url: string) {
  const rows = i.def.details.map(([label, key]) => [label, key === "focus" ? FOCUS_OPTION[i.focus] : i.fields[key]] as const).filter(([, v]) => v);
  return [
    `Hi ${i.vars.name},`,
    "",
    i.content.heading,
    "",
    ...paragraphs.flatMap((p) => [p, ""]),
    ...rows.map(([l, v]) => `${l}: ${v}`),
    ...(rows.length ? [""] : []),
    `${i.content.button}: ${url}`,
    "",
    "Support:",
    ...i.support.map((s) => `- ${s.name}, ${s.role}`),
    "",
    "IEEE MET FR Team",
  ].join("\n").replace(/\n{3,}/g, "\n\n") || subject;
}

/** Builds one designed email: table layout and inline styles, with light and dark versions. */
export function renderTeamMail(i: RenderInput) {
  const t = TONE[i.def.tone];
  const subject = fill(i.content.subject, i.vars).trim() || i.def.title;
  const heading = fill(i.content.heading, i.vars);
  const paragraphs = [fill(i.content.body, i.vars), i.note.trim()]
    .filter(Boolean)
    .flatMap((b) => b.split(/\n{2,}/))
    .map((p) => p.trim())
    .filter(Boolean);
  const url = buttonUrl(i.def, i.fields, i.focus, i.site);
  const button = fill(i.content.button, i.vars);
  const mode = i.mode ?? "auto";
  const dark = mode === "dark" ? DARK_CSS : mode === "auto" ? `@media (prefers-color-scheme: dark){${DARK_CSS}}` : "";
  const urgent = i.def.tone === "urgent";

  const rows = i.def.details
    .map(([label, key]) => [label, key === "focus" ? FOCUS_OPTION[i.focus] : i.fields[key]] as const)
    .filter(([, v]) => v);
  const details = rows.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="box" style="margin:0 0 22px;background:#f3f7fc;border:1px solid #e1e9f4;border-radius:14px"><tr><td style="padding:14px 16px">${rows
        .map(
          ([l, v], n) =>
            `<div style="font-family:${FONT};font-size:12px;letter-spacing:.4px;color:#6b7a91;text-transform:uppercase" class="tx3">${esc(l)}</div><div style="font-family:${FONT};font-size:16px;font-weight:700;color:#13233d;margin:2px 0 ${n === rows.length - 1 ? 0 : 10}px" class="tx">${esc(v)}</div>`,
        )
        .join("")}</td></tr></table>`
    : "";

  const support = i.support
    .map(
      (s) =>
        `<tr><td style="border-left:3px solid ${t.accent};padding:3px 0 3px 10px;font-family:${FONT};font-size:13px;line-height:1.5;color:#3a4a63" class="tx2"><b style="color:#13233d" class="tx">${esc(s.name)}</b> · ${esc(s.role)}</td></tr><tr><td style="height:6px;font-size:0;line-height:0">&nbsp;</td></tr>`,
    )
    .join("");

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${esc(subject)}</title>
<style>:root{color-scheme:light dark;supported-color-schemes:light dark}${dark}</style></head>
<body class="bg-page" style="margin:0;padding:0;background:#e9eef6;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden">${esc(heading)}. ${esc(paragraphs[0] ?? "")}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="bg-page" style="background:#e9eef6">
 <tr><td align="center" style="padding:26px 14px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="bg-card shadow" style="max-width:520px;border-radius:22px;overflow:hidden;background:#ffffff;box-shadow:0 18px 40px -24px rgba(0,40,94,.45)">
   <tr><td align="center" style="background:#00285e;background-image:linear-gradient(160deg,#00285e,#0a4a8f);padding:26px 24px 24px">
    <table role="presentation" cellpadding="0" cellspacing="0" align="center"><tr>
     <td style="vertical-align:middle"><img src="${i.site}/email/fr-hub-mark.png" width="38" height="38" alt="" style="display:block;border:0"></td>
     <td style="vertical-align:middle;padding-left:10px;text-align:left;font-family:${FONT};color:#ffffff"><div style="font-size:19px;font-weight:800;letter-spacing:-.2px;line-height:1.1">IEEE MET</div><div style="font-size:11px;color:#b9cbe4;letter-spacing:.3px">Student Branch · FR Team</div></td>
    </tr></table>
   </td></tr>
   <tr><td style="height:5px;background:${t.edge};font-size:0;line-height:0">&nbsp;</td></tr>
   <tr><td align="center" style="padding:30px 26px 6px;font-family:${FONT}">
    <div style="font-size:26px;line-height:1.2;font-weight:800;color:${urgent ? "#dc2626" : "#00285e"}" class="${urgent ? "" : "tx"}">${i.def.emoji} ${esc(heading)}</div>
    <div style="font-size:17px;font-weight:700;color:#13233d;margin-top:10px" class="tx">${esc(i.recipientName || i.vars.name)}</div>
    <div style="margin-top:10px"><span class="${urgent ? "pill-urgent" : "pill"}" style="display:inline-block;border-radius:99px;padding:4px 12px;background:${t.pillBg};color:${t.pillFg};font-size:11px;font-weight:800;letter-spacing:.8px">${esc(i.def.badge)}</span></div>
   </td></tr>
   <tr><td style="padding:20px 26px 6px;font-family:${FONT};color:#13233d">
    ${paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:15.5px;line-height:1.65;color:#3a4a63" class="tx2">${esc(p).replace(/\n/g, "<br>")}</p>`).join("")}
    ${details}
    <table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:6px auto 8px"><tr><td align="center" style="border-radius:14px;background:${t.btnBg}">
     <a href="${esc(url)}" style="display:inline-block;padding:15px 30px;font-family:${FONT};font-size:16px;font-weight:800;color:${t.btnFg};text-decoration:none;border-radius:14px">${esc(button)}</a>
    </td></tr></table>
   </td></tr>
   <tr><td style="padding:14px 26px 6px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="box" style="background:#f3f7fc;border:1px solid #e1e9f4;border-radius:14px"><tr><td style="padding:14px 16px">
     <div style="font-family:${FONT};font-size:11px;font-weight:800;letter-spacing:.8px;color:#6b7a91;margin-bottom:8px" class="tx3">NEED HELP? ASK US</div>
     <table role="presentation" cellpadding="0" cellspacing="0">${support}</table>
    </td></tr></table>
   </td></tr>
   <tr><td align="center" class="rule" style="padding:20px 26px 24px;font-family:${FONT};font-size:12px;line-height:1.6;color:#7a879b;border-top:1px solid #e6ecf4;margin-top:14px" ><span class="tx3">© ${new Date().getFullYear()} IEEE MET · FR Team<br>Sent by ${esc(i.sender || "the FR team")}. Reply to this email to reach them.</span></td></tr>
  </table>
 </td></tr>
</table>
</body></html>`;

  return { subject, html, text: plainText(i, subject, paragraphs, url) };
}

// ---- support block, audiences, custom mails ----------------------------------------

/** Omar, Basmala, Fatma and Rawan, with positions from their accounts. The same four whoever sends. */
export function buildSupport(people: MailRecipient[]): SupportPerson[] {
  const out: SupportPerson[] = TEAM_ADMINS.map((a) => ({ name: a.name, role: people.find((p) => p.email === a.email)?.position || a.fallbackPosition }));
  for (const h of MAIL_HR) {
    const p = people.find((x) => x.role === "hr" && h.match.test(x.name.trim()));
    out.push({ name: p?.name.trim() || h.name, role: "HR" });
  }
  return out;
}

/** "Omar Ahmed Abdelazim or Basmala Attia": who to ask when something is unclear. */
export const CONTACTS = TEAM_ADMINS.map((a) => a.name).join(" or ");

/** Everyone a mail may go to, from the full list of people on the site. */
export function audienceFor(def: Pick<MailDef, "audience">, people: MailRecipient[]) {
  if (def.audience === "all") return people;
  const admins = new Set(TEAM_ADMINS.map((a) => a.email));
  return people.filter((p) => p.role === "member" || (p.role === "admin" && admins.has(p.email)));
}

export type CustomMail = {
  id: string;
  title: string;
  tone: Tone;
  audience: "everyone" | "all";
  content: MailContent;
  /** a page on the site ("/app") or a full link */
  link: string;
  /** when set, the sender fills this in every time (e.g. "Date") and {detail} shows it */
  detailLabel: string;
};

export const CUSTOM_EMOJI: Record<Tone, string> = { info: "📣", warn: "⏳", urgent: "🚨" };
export const SITE_PAGES: { path: string; label: string }[] = [
  { path: "/app", label: "FR Hub home" },
  { path: "/app/emails", label: "Email composer" },
  { path: "/app/sent", label: "My emails" },
  { path: "/app/leaderboard", label: "Leaderboard" },
];

export function customToDef(c: CustomMail): MailDef {
  return {
    id: c.id,
    custom: true,
    title: c.title,
    blurb: c.content.heading,
    goesTo: c.audience === "all" ? "Everyone on the site: members, HR and all admins" : "All members, Omar and Basmala",
    emoji: CUSTOM_EMOJI[c.tone],
    badge: c.title.toUpperCase().slice(0, 18),
    tone: c.tone,
    audience: c.audience,
    fields: c.detailLabel ? [{ key: "detail", label: c.detailLabel, placeholder: c.detailLabel, required: true }] : [],
    details: c.detailLabel ? [[c.detailLabel, "detail"]] : [],
    button: /^https?:\/\//i.test(c.link) ? { url: c.link } : { path: c.link || "/app" },
    defaults: c.content,
  };
}

/** Looks a mail up among the built-in ones and the custom ones. */
export function findMail(id: string, custom: CustomMail[] = []): MailDef | undefined {
  const c = custom.find((x) => x.id === id);
  return c ? customToDef(c) : MAIL_DEFS.find((d) => d.id === id);
}
