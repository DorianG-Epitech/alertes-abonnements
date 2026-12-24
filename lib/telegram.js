import { collectCryptoPrices } from "./collectors.js";

const DISCLAIMER = "Information uniquement : ces prix et alertes sont purement informatifs et ne constituent en aucun cas un conseil en investissement.";
const chatAlerts = new Map();

export async function handleTelegramUpdate(update) {
  const msg = update?.message;
  if (!msg?.chat?.id || !msg?.text) return { ok: true, ignored: true };
  const chatId = msg.chat.id;
  const text = String(msg.text).trim();
  const [cmd, ...args] = text.split(/\s+/);
  const lowerCmd = cmd.toLowerCase().split("@")[0];
  let reply = "";

  if (lowerCmd === "/start" || lowerCmd === "/help") {
    reply = [
      "Bienvenue sur CryptoPulse Alertes !",
      "Commandes gratuites :",
      "- /price [BTC|ETH|SOL|ADA|XRP] : Cours spot EUR en direct",
      "- /alert BTC > 50000 : Creer une alerte de seuil (max 2 en gratuit)",
      "- /alerts : Voir vos alertes actives",
      "- /pro : Passer en Pro (alertes illimitees + variations 24h)",
      "- /disclaimer : Mentions legales",
      "",
      DISCLAIMER,
    ].join("\n");
  } else if (lowerCmd === "/disclaimer") {
    reply = DISCLAIMER;
  } else if (lowerCmd === "/pro") {
    const checkoutUrl = process.env.STRIPE_CRYPTO_PRO_URL || "https://alertes-abonnements.vercel.app/crypto-telegram#pro";
    reply = ["CryptoPulse Pro (4,90 EUR/mois)", "- Alertes illimitees (BTC, ETH, SOL, ADA, XRP)", "- Alertes volatilite 24h", "Lien : " + checkoutUrl, "", DISCLAIMER].join("\n");
  } else if (lowerCmd === "/price") {
    const syms = args.length ? args.slice(0, 5) : ["BTC", "ETH", "SOL"];
    const data = await collectCryptoPrices(syms);
    const lines = data.items.map((p) => {
      const chg = p.change24hPct !== null ? ` (${p.change24hPct >= 0 ? "+" : ""}${p.change24hPct}%)` : "";
      return `- ${p.symbol}/EUR : ${p.priceEur} EUR${chg}`;
    });
    reply = [`Cours spot (${data.source}) :`, ...(lines.length ? lines : ["Symbole non supporte."]), "", DISCLAIMER].join("\n");
  } else if (lowerCmd === "/alert") {
    const [symRaw, op, valRaw] = args;
    const sym = (symRaw || "").toUpperCase();
    const val = Number(valRaw);
    if (!["BTC", "ETH", "SOL", "ADA", "XRP"].includes(sym) || ![">", "<"].includes(op) || !Number.isFinite(val) || val <= 0) {
      reply = "Format attendu : /alert BTC > 50000 ou /alert SOL < 50";
    } else {
      const existing = chatAlerts.get(chatId) || [];
      if (existing.length >= 2) {
        reply = "Limite gratuite atteinte (2 alertes). Utilisez /pro pour des alertes illimitees.";
      } else {
        existing.push({ symbol: sym, operator: op, thresholdEur: val, createdAt: new Date().toISOString() });
        chatAlerts.set(chatId, existing);
        reply = `Alerte enregistree : ${sym}/EUR ${op} ${val} EUR\n\n${DISCLAIMER}`;
      }
    }
  } else if (lowerCmd === "/alerts") {
    const existing = chatAlerts.get(chatId) || [];
    reply = existing.length
      ? ["Vos alertes actives :", ...existing.map((a, i) => `${i + 1}. ${a.symbol}/EUR ${a.operator} ${a.thresholdEur} EUR`)].join("\n")
      : "Aucune alerte active. Creez-en une avec /alert BTC > 50000";
  } else {
    reply = "Commande inconnue. Tapez /help pour voir la liste des commandes.";
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (token && chatId !== "test-chat") {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: reply }),
    });
  }
  return { ok: true, chatId, command: lowerCmd, reply, sentToTelegram: Boolean(token && chatId !== "test-chat") };
}