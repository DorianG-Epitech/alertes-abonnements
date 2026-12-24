import { handleTelegramUpdate } from "../lib/telegram.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (secret && req.headers["x-telegram-bot-api-secret-token"] !== secret) {
    return res.status(401).json({ error: "Unauthorized webhook secret" });
  }
  try {
    const update = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const result = await handleTelegramUpdate(update);
    return res.status(200).json(result);
  } catch (err) {
    return res.status(500).json({ error: err?.message || "Telegram handler error" });
  }
}
