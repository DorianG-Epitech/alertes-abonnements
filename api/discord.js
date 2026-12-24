import { verifyDiscordSignature, handleDiscordInteraction } from "../lib/discord.js";

export const config = { api: { bodyParser: false } };

async function readRawBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  return Buffer.concat(chunks).toString("utf8");
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const rawBody = await readRawBody(req);
  const publicKeyHex = process.env.DISCORD_PUBLIC_KEY;

  if (publicKeyHex) {
    const ok = verifyDiscordSignature({
      rawBody,
      signatureHex: req.headers["x-signature-ed25519"],
      timestamp: req.headers["x-signature-timestamp"],
      publicKeyHex,
    });
    if (!ok) return res.status(401).send("Invalid request signature");
  }

  try {
    const interaction = JSON.parse(rawBody || "{}");
    const response = await handleDiscordInteraction(interaction);
    return res.status(200).json(response);
  } catch (err) {
    return res.status(400).json({ error: err?.message || "Invalid Discord interaction" });
  }
}
