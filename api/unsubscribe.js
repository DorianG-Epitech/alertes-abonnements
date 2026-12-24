import { verifyToken, removeSubscriber } from "../lib/store.js";

export default async function handler(req, res) {
  const token = String(req.query.token || "");
  const payload = verifyToken(token);
  if (!payload || payload.action !== "unsub") {
    return res.status(400).send("Lien de désinscription invalide ou expiré.");
  }
  await removeSubscriber({ idea: payload.idea, email: payload.email });
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  return res.status(200).send(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Désinscription confirmée</title></head>
<body style="font-family:sans-serif;max-width:520px;margin:60px auto;padding:24px;">
  <h1>Désinscription confirmée</h1>
  <p>L'adresse <strong>${payload.email}</strong> a bien été retirée de ce service d'alerte (RGPD).</p>
  <p><a href="/">Retour à l'accueil</a></p>
</body></html>`);
}
