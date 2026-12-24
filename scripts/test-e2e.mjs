import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import assert from "node:assert/strict";

import {
  collectTenders,
  collectCryptoPrices,
  collectPriceDrops,
  collectBodaccNotices,
  collectTechInternships,
  collectAiNewsletter,
  collectSectorProcurementNewsletter,
} from "../lib/collectors.js";
import { saveSubscriber, verifyToken, removeSubscriber, signToken } from "../lib/store.js";
import { renderDigestHtml, sendEmail } from "../lib/email.js";
import { handleTelegramUpdate } from "../lib/telegram.js";
import { verifyDiscordSignature, handleDiscordInteraction } from "../lib/discord.js";

const BASE = "/workspace/revenus";
const TEST_EMAIL = "test-e2e@example.invalid";

const IDEA_DIRS = {
  73: "idea-73-alertes-marches-publics",
  74: "idea-74-bot-telegram-crypto",
  75: "idea-75-bot-discord-premium",
  76: "idea-76-alertes-baisse-prix",
  77: "idea-77-alertes-bodacc",
  78: "idea-78-alertes-stages-tech",
  79: "idea-79-newsletter-veille-ia",
  80: "idea-80-newsletter-marches-publics",
};

for (const dir of Object.values(IDEA_DIRS)) {
  await fs.mkdir(path.join(BASE, dir), { recursive: true });
}

async function writeArtifact(idea, filename, content) {
  const full = path.join(BASE, IDEA_DIRS[idea], filename);
  await fs.writeFile(full, typeof content === "string" ? content : JSON.stringify(content, null, 2) + "\n", "utf8");
}

const summary = [];

// 73: Public procurement alerts
{
  const data = await collectTenders({ query: "informatique", limitPerSource: 3 });
  assert.ok(data.count > 0, "Idea 73 should return tenders");
  const sub = await saveSubscriber({ idea: 73, email: TEST_EMAIL, keyword: "informatique", consent: true });
  const unsubPayload = verifyToken(sub.unsubscribeToken);
  assert.equal(unsubPayload.email, TEST_EMAIL);
  const html = renderDigestHtml({
    title: "Alertes Marchés Publics — informatique",
    subtitle: "Test E2E automatique",
    items: data.items.map((t) => ({ meta: t.source + " • " + t.buyer, title: t.title, url: t.url, detail: t.deadline || "" })),
    attribution: "Sources : BOAMP, TED, UK Contracts Finder.",
    unsubscribeUrl: "https://alertes-abonnements.vercel.app/api/unsubscribe?token=" + sub.unsubscribeToken,
  });
  const delivery = await sendEmail({ to: TEST_EMAIL, subject: "[Test] Alertes Marchés Publics", html, dryRun: true });
  assert.equal(delivery.mode, "dry-run");
  await removeSubscriber({ idea: 73, email: TEST_EMAIL });
  await writeArtifact(73, "test-output.json", { data, delivery, gdprUnsubscribeVerified: true });
  await writeArtifact(73, "sample-email.html", html);
  summary.push({ idea: 73, ok: true, count: data.count, sources: data.sourcesStatus });
}

// 74: Telegram Crypto Bot
{
  const prices = await collectCryptoPrices(["BTC", "ETH", "SOL"]);
  assert.ok(prices.count >= 3, "Idea 74 should fetch BTC/ETH/SOL");
  const rStart = await handleTelegramUpdate({ message: { chat: { id: "test-chat" }, text: "/start" } });
  const rPrice = await handleTelegramUpdate({ message: { chat: { id: "test-chat" }, text: "/price BTC ETH SOL" } });
  const rAlert = await handleTelegramUpdate({ message: { chat: { id: "test-chat" }, text: "/alert BTC > 999999" } });
  const rAlerts = await handleTelegramUpdate({ message: { chat: { id: "test-chat" }, text: "/alerts" } });
  assert.ok(rPrice.reply.includes("informatif"), "Crypto reply must contain disclaimer");
  await writeArtifact(74, "test-output.json", { prices, transcript: [rStart, rPrice, rAlert, rAlerts] });
  summary.push({ idea: 74, ok: true, count: prices.count, source: prices.source });
}

// 75: Discord Bot (including real Ed25519 signature verification test)
{
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const rawPub = publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("hex");
  const ts = String(Math.floor(Date.now() / 1000));
  const pingBody = JSON.stringify({ type: 1 });
  const sigHex = crypto.sign(null, Buffer.from(ts + pingBody, "utf8"), privateKey).toString("hex");
  assert.equal(verifyDiscordSignature({ rawBody: pingBody, signatureHex: sigHex, timestamp: ts, publicKeyHex: rawPub }), true);
  assert.equal(verifyDiscordSignature({ rawBody: pingBody + "x", signatureHex: sigHex, timestamp: ts, publicKeyHex: rawPub }), false);

  const rPing = await handleDiscordInteraction({ type: 1 });
  assert.equal(rPing.type, 1);
  const rTenders = await handleDiscordInteraction({ type: 2, data: { name: "tenders", options: [{ name: "keyword", value: "cloud" }] } });
  const rBodacc = await handleDiscordInteraction({ type: 2, data: { name: "bodacc", options: [] } });
  const rCrypto = await handleDiscordInteraction({ type: 2, data: { name: "crypto", options: [{ name: "symbol", value: "BTC" }] } });
  assert.ok(rCrypto.data.content.includes("pas un conseil financier"));
  await writeArtifact(75, "test-output.json", { ed25519Verified: true, rPing, rTenders, rBodacc, rCrypto });
  summary.push({ idea: 75, ok: true, ed25519Verified: true });
}

// 76: Price Drop Alerts with Affiliate Tagging
{
  const data = await collectPriceDrops({ limit: 8 });
  assert.ok(data.count > 0, "Idea 76 should return Dealabs items");
  const html = renderDigestHtml({
    title: "Radar Baisse de Prix du jour",
    subtitle: "Sélection automatique des meilleures offres",
    items: data.items.map((d) => ({ meta: d.source, title: d.title, url: d.url, detail: d.summary })),
    disclaimer: data.disclosure,
    unsubscribeUrl: "https://alertes-abonnements.vercel.app/api/unsubscribe?token=" + signToken({ action: "unsub", idea: 76, email: TEST_EMAIL }),
  });
  const delivery = await sendEmail({ to: TEST_EMAIL, subject: "[Test] Radar Baisse de Prix", html, dryRun: true });
  await writeArtifact(76, "test-output.json", { data, delivery });
  await writeArtifact(76, "sample-email.html", html);
  summary.push({ idea: 76, ok: true, count: data.count });
}

// 77: BODACC Legal Notices Alerts
{
  const data = await collectBodaccNotices({ limit: 8 });
  assert.ok(data.count > 0, "Idea 77 should return BODACC notices");
  const html = renderDigestHtml({
    title: "Sentinelle BODACC — Annonces légales",
    subtitle: "Dernières parutions officielles",
    items: data.items.map((b) => ({ meta: b.type + " • " + b.city, title: b.company, url: b.url, detail: b.siren ? "SIREN : " + b.siren : "" })),
    attribution: "Source : BODACC Open Data (DILA).",
    unsubscribeUrl: "https://alertes-abonnements.vercel.app/api/unsubscribe?token=" + signToken({ action: "unsub", idea: 77, email: TEST_EMAIL }),
  });
  const delivery = await sendEmail({ to: TEST_EMAIL, subject: "[Test] Sentinelle BODACC", html, dryRun: true });
  await writeArtifact(77, "test-output.json", { data, delivery });
  await writeArtifact(77, "sample-email.html", html);
  summary.push({ idea: 77, ok: true, count: data.count, totalInDataset: data.totalInDataset });
}

// 78: Tech Internships & Junior Alerts
{
  const data = await collectTechInternships({ limit: 8 });
  assert.ok(data.count > 0, "Idea 78 should return tech internships/junior jobs");
  const html = renderDigestHtml({
    title: "Radar Stages & Postes Juniors Tech",
    subtitle: "Nouvelles opportunités Europe & Remote",
    items: data.items.map((s) => ({ meta: s.source + " • " + s.company + " • " + s.location, title: s.title, url: s.url })),
    attribution: "Sources : Arbeitnow API, Remotive API.",
    unsubscribeUrl: "https://alertes-abonnements.vercel.app/api/unsubscribe?token=" + signToken({ action: "unsub", idea: 78, email: TEST_EMAIL }),
  });
  const delivery = await sendEmail({ to: TEST_EMAIL, subject: "[Test] Radar Stages Tech", html, dryRun: true });
  await writeArtifact(78, "test-output.json", { data, delivery });
  await writeArtifact(78, "sample-email.html", html);
  summary.push({ idea: 78, ok: true, count: data.count });
}

// 79: Automated AI Newsletter
{
  const data = await collectAiNewsletter({ limitPerSource: 4 });
  assert.ok(data.totalItems > 0, "Idea 79 should return AI newsletter items");
  const items = [
    ...data.sections.papers.map((p) => ({ meta: p.source, title: p.title, url: p.url, detail: p.summary })),
    ...data.sections.community.map((c) => ({ meta: c.source + " (" + c.points + " pts)", title: c.title, url: c.url })),
    ...data.sections.research.map((r) => ({ meta: r.source, title: r.title, url: r.url, detail: r.summary })),
  ];
  const html = renderDigestHtml({
    title: "Brief Veille IA — Édition du " + data.issueDate,
    subtitle: "Synthèse hebdomadaire générée automatiquement depuis des sources publiques",
    items,
    attribution: data.attribution,
    unsubscribeUrl: "https://alertes-abonnements.vercel.app/api/unsubscribe?token=" + signToken({ action: "unsub", idea: 79, email: TEST_EMAIL }),
  });
  const delivery = await sendEmail({ to: TEST_EMAIL, subject: "[Test] Brief Veille IA", html, dryRun: true });
  await writeArtifact(79, "test-output.json", { data, delivery });
  await writeArtifact(79, "sample-email.html", html);
  summary.push({ idea: 79, ok: true, totalItems: data.totalItems });
}

// 80: Sector Public Procurement Newsletter
{
  const data = await collectSectorProcurementNewsletter({ sector: "it", limit: 4 });
  assert.ok(data.count > 0, "Idea 80 should return sector procurement items");
  const html = renderDigestHtml({
    title: "Newsletter Marchés Publics — " + data.sectorLabel,
    subtitle: "Édition du " + data.issueDate,
    items: data.items.map((t) => ({ meta: t.source + " • " + t.buyer, title: t.title, url: t.url, detail: t.deadline || "" })),
    attribution: data.attribution,
    unsubscribeUrl: "https://alertes-abonnements.vercel.app/api/unsubscribe?token=" + signToken({ action: "unsub", idea: 80, email: TEST_EMAIL }),
  });
  const delivery = await sendEmail({ to: TEST_EMAIL, subject: "[Test] Newsletter Marchés Publics IT", html, dryRun: true });
  await writeArtifact(80, "test-output.json", { data, delivery });
  await writeArtifact(80, "sample-email.html", html);
  summary.push({ idea: 80, ok: true, count: data.count });
}

console.log(JSON.stringify({ allPassed: true, testedAt: new Date().toISOString(), summary }, null, 2));
