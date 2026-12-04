// The password reset email: table layout and inline styles so it looks the same in Gmail, Outlook and phones.

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function resetEmail({ name, email, link, site }: { name: string; email: string; link: string; site: string }) {
  const first = name.trim().split(/\s+/)[0] || "there";
  const subject = "Set a new password for FR Hub";
  const text = [
    `Hi ${first},`,
    "",
    `Someone asked to reset the password for your FR Hub account (${email}). Open this link to choose a new one:`,
    link,
    "",
    "The link works once and expires in 1 hour.",
    "If you didn't ask for this, ignore this email. Your password stays the same.",
    "",
    "IEEE MET Fundraising team",
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${subject}</title></head>
<body style="margin:0;padding:0;background:#e9eef6;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden">Choose a new password for FR Hub. The link expires in 1 hour.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9eef6">
 <tr><td align="center" style="padding:28px 14px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;border-radius:22px;overflow:hidden;background:#ffffff;box-shadow:0 18px 40px -24px rgba(0,40,94,.45)">
   <tr><td style="background:#00285e;padding:26px 28px 22px">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
     <td style="vertical-align:middle"><img src="${site}/email/fr-hub-mark.png" width="40" height="40" alt="" style="display:block;border:0"></td>
     <td style="vertical-align:middle;padding-left:10px;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:20px;font-weight:800;color:#ffffff;letter-spacing:-.2px">FR Hub</td>
     <td style="vertical-align:middle;padding-left:10px"><span style="display:inline-block;border:1px solid rgba(255,255,255,.35);border-radius:99px;padding:2px 9px;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11px;color:#c9d7ea">IEEE MET</span></td>
    </tr></table>
    <div style="font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:28px;line-height:1.2;font-weight:800;color:#ffffff;padding-top:26px">Locked out? Let's fix that.</div>
   </td></tr>
   <tr><td style="height:5px;background:#ffc934;font-size:0;line-height:0">&nbsp;</td></tr>
   <tr><td style="padding:28px 28px 8px;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#13233d">
    <p style="margin:0 0 12px;font-size:17px;font-weight:700">Hi ${esc(first)},</p>
    <p style="margin:0 0 22px;font-size:16px;line-height:1.6;color:#3a4a63">Someone asked to reset the password for your FR Hub account <b style="color:#13233d">${esc(email)}</b>. Tap the button to choose a new one.</p>
    <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:14px;background:#ffc934">
     <a href="${esc(link)}" style="display:inline-block;padding:14px 26px;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:16px;font-weight:800;color:#071a33;text-decoration:none;border-radius:14px">Set a new password</a>
    </td></tr></table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px"><tr><td style="background:#f2f6fb;border-radius:14px;padding:14px 16px;font-size:14px;line-height:1.6;color:#3a4a63">
     The link works <b>once</b> and expires in <b>1 hour</b>.<br>Didn't ask for this? Ignore this email. Your password stays the same.
    </td></tr></table>
    <p style="margin:22px 0 0;font-size:12px;line-height:1.6;color:#7a879b">Button not working? Copy this link into your browser:<br><a href="${esc(link)}" style="color:#00629b;word-break:break-all">${esc(link)}</a></p>
   </td></tr>
   <tr><td style="padding:22px 28px 26px;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;color:#7a879b;border-top:1px solid #e6ecf4">
    IEEE MET Fundraising team · <a href="${site}" style="color:#00629b;text-decoration:none">fr-team.vercel.app</a>
   </td></tr>
  </table>
 </td></tr>
</table>
</body></html>`;
  return { subject, text, html };
}
