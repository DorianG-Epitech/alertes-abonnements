import crypto from "node:crypto";
import { collectTenders, collectBodaccNotices, collectCryptoPrices } from "./collectors.js";

export function verifyDiscordSignature({ rawBody, signatureHex, timestamp, publicKeyHex }) {
  if (!signatureHex || !timestamp || !publicKeyHex) return false;
  try {
    const spkiPrefix = Buffer.from("302a300506032b6570032100", "hex");
    const pubKeyDer = Buffer.concat([spkiPrefix, Buffer.from(publicKeyHex, "hex")]);
    const keyObj = crypto.createPublicKey({ key: pubKeyDer, format: "der", type: "spki" });
    return crypto.verify(null, Buffer.from(timestamp + rawBody, "utf8"), keyObj, Buffer.from(signatureHex, "hex"));
  } catch {
    return false;
  }
}

export async function handleDiscordInteraction(interaction) {
  if (interaction?.type === 1) return { type: 1 };
  if (interaction?.type === 2) {
    const name = interaction.data?.name;
    const opts = Object.fromEntries((interaction.data?.options || []).map((o) => [o.name, o.value]));
    if (name === "tenders") {
      const data = await collectTenders({ query: opts.keyword || "", limitPerSource: 2 });
      const lines = data.items.slice(0, 4).map((t) => `- **[${t.source}]** ${t.title.slice(0, 90)} - [Voir](${t.url})`);
      return { type: 4, data: { content: `**Marches publics (${data.query})**\n${lines.join("\n") || "Aucun resultat."}\n_Passer en Pro (/pro) pour les alertes automatiques par salon._` } };
    }
    if (name === "bodacc") {
      const data = await collectBodaccNotices({ query: opts.company || "", limit: 4 });
      const lines = data.items.map((b) => `- **${b.company}** (${b.type}, ${b.city}) - [Annonce](${b.url})`);
      return { type: 4, data: { content: `**Annonces legales BODACC (${data.query})**\n${lines.join("\n") || "Aucune annonce."}` } };
    }
    if (name === "crypto") {
      const sym = opts.symbol ? [String(opts.symbol).toUpperCase()] : ["BTC", "ETH", "SOL"];
      const data = await collectCryptoPrices(sym);
      const lines = data.items.map((p) => `- **${p.symbol}/EUR** : ${p.priceEur} EUR (${p.change24hPct ?? 0}%)`);
      return { type: 4, data: { content: `**Cours spot (${data.source})**\n${lines.join("\n")}\n_Information uniquement, pas un conseil financier._` } };
    }
    if (name === "pro") {
      const url = process.env.STRIPE_DISCORD_PRO_URL || "https://alertes-abonnements.vercel.app/discord-bot#pro";
      return { type: 4, data: { content: `**VeilleBot Pro (9 EUR/mois par serveur)**\n- Alertes automatiques illimitees (BODACC, marches publics, crypto)\n- Webhooks personnalises\nActiver Pro : ${url}` } };
    }
    return { type: 4, data: { content: "**VeilleBot - Commandes** : /tenders [keyword], /bodacc [company], /crypto [symbol], /pro." } };
  }
  return { type: 4, data: { content: "Interaction non geree." } };
}