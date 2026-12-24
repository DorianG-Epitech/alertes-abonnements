// GDPR-compliant HTML email builder + Resend API sender (safe dry-run by default)
function escapeHtml(str = "") {
  return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function renderDigestHtml({ title, subtitle, items = [], attribution = "", disclaimer = "", unsubscribeUrl = "#" }) {
  const rows = items.map((it) => {
    const detailHtml = it.detail ? `<div style="font-size:13px;color:#334155;margin-top:4px;">${escapeHtml(it.detail)}</div>` : "";
    return `<li style="margin:0 0 14px;padding:12px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;list-style:none;">`
      + `<div style="font-size:12px;color:#64748b;margin-bottom:4px;">${escapeHtml(it.meta || it.source || "")}</div>`
      + `<a href="${escapeHtml(it.url || "#")}" style="font-size:15px;font-weight:600;color:#0f172a;text-decoration:none;">${escapeHtml(it.title || "")}</a>`
      + detailHtml + `</li>`;
  }).join("");

  const discHtml = disclaimer ? `<p style="margin:20px 0 0;padding:10px 12px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;font-size:12px;color:#92400e;">${escapeHtml(disclaimer)}</p>` : "";
  const attrHtml = attribution ? `<p style="margin:16px 0 0;font-size:12px;color:#64748b;">${escapeHtml(attribution)}</p>` : "";

  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head>`
    + `<body style="margin:0;padding:24px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;color:#0f172a;">`
    + `<div style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:12px;padding:28px;border:1px solid #e2e8f0;">`
    + `<h1 style="margin:0 0 6px;font-size:22px;color:#0f172a;">${escapeHtml(title)}</h1>`
    + `<p style="margin:0 0 20px;font-size:14px;color:#475569;">${escapeHtml(subtitle)}</p>`
    + `<ul style="margin:0;padding:0;">${rows || "<li>Aucun nouvel element sur cette periode.</li>"}</ul>`
    + discHtml + attrHtml
    + `<hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0;">`
    + `<p style="margin:0;font-size:12px;color:#94a3b8;">Vous recevez cet e-mail suite a votre inscription volontaire (opt-in RGPD). `
    + `<a href="${escapeHtml(unsubscribeUrl)}" style="color:#475569;">Se desinscrire en un clic</a>.</p>`
    + `</div></body></html>`;
}

export async function sendEmail({ to, subject, html, dryRun = false }) {
  const isTestRecipient = /@(example\.(com|org|net|invalid)|test\.local)$/i.test(to);
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || "Alertes Veille <onboarding@resend.dev>";
  if (dryRun || isTestRecipient || !apiKey) {
    return {
      mode: "dry-run",
      reason: !apiKey ? "RESEND_API_KEY non configuree" : isTestRecipient ? "Destinataire de test" : "Mode dry-run",
      to, from, subject,
      htmlBytes: Buffer.byteLength(html, "utf8"),
    };
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, html }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Resend error ${res.status}: ${JSON.stringify(body)}`);
  return { mode: "sent", provider: "resend", id: body.id, to, subject };
}