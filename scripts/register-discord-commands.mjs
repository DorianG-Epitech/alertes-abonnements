// Run once after creating your Discord application at https://discord.com/developers/applications
const appId = process.env.DISCORD_APPLICATION_ID;
const botToken = process.env.DISCORD_BOT_TOKEN;

if (!appId || !botToken) {
  console.error("Set DISCORD_APPLICATION_ID and DISCORD_BOT_TOKEN before running.");
  process.exit(1);
}

const commands = [
  { name: "tenders", description: "Rechercher des marchés publics (BOAMP, TED, UK)", options: [{ name: "keyword", description: "Mot-clé", type: 3, required: false }] },
  { name: "bodacc", description: "Consulter les dernières annonces légales BODACC", options: [{ name: "company", description: "Nom d'entreprise ou SIREN", type: 3, required: false }] },
  { name: "crypto", description: "Cours spot crypto EUR (informatif uniquement)", options: [{ name: "symbol", description: "BTC, ETH, SOL, ADA ou XRP", type: 3, required: false }] },
  { name: "pro", description: "Découvrir VeilleBot Pro (alertes automatiques par salon)" },
  { name: "help", description: "Afficher les commandes disponibles" },
];

const res = await fetch(`https://discord.com/api/v10/applications/${appId}/commands`, {
  method: "PUT",
  headers: { Authorization: `Bot ${botToken}`, "Content-Type": "application/json" },
  body: JSON.stringify(commands),
});
console.log("Discord API status:", res.status, await res.text());
