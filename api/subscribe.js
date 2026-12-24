import { saveSubscriber } from "../lib/store.js";
import { renderDigestHtml, sendEmail } from "../lib/email.js";

const IDEA_NAMES = {
  73: "Alertes Marchés Publics",
  74: "CryptoPulse Telegram",
  75: "VeilleBot Discord",
  76: "Radar Baisse de Prix",
  77: "Sentinelle BODACC",
  78: "Radar Stages Tech",
  79: "Brief Veille IA",
  80: "Newsletter Marchés Publics",
};

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const idea = Number(body.idea);
    if (!IDEA_NAMES[idea]) return res.status(400).json({ error: "Service inconnu" });

    const { record, unsubscribeToken, persistence } = await saveSubscriber({
      idea,
      email: body.email,
      keyword: body.keyword || "",
      sector: body.sector || "it",
      consent: Boolean(body.consent),
    });

    const host = req.headers.host || "alertes-abonnements.vercel.app";
    const proto = host.includes("localhost") ? "http" : "https";
    const unsubscribeUrl = `${proto}://${host}/api/unsubscribe?token=${encodeURIComponent(unsubscribeToken)}`;

    const html = renderDigestHtml({
      title: `Inscription confirmée — ${IDEA_NAMES[idea]}`,
      subtitle: `Votre veille est active${record.keyword ? ` pour le mot-clé "${record.keyword}"` : ""}.`,
      items: [
        {
          meta: "Confirmation opt-in RGPD",
          title: `Service : ${IDEA_NAMES[idea]}`,
          detail: "Vous recevrez uniquement les alertes ou éditions correspondant à votre demande. Désinscription en un clic à tout moment.",
          url: `${proto}://${host}`,
        },
      ],
      unsubscribeUrl,
    });

    const emailResult = await sendEmail({
      to: record.email,
      subject: `[Confirmation] ${IDEA_NAMES[idea]}`,
      html,
    });

    return res.status(200).json({
      ok: true,
      service: IDEA_NAMES[idea],
      persistence,
      unsubscribeUrl,
      emailDelivery: emailResult,
    });
  } catch (err) {
    return res.status(400).json({ error: err?.message || "Erreur d'inscription" });
  }
}
