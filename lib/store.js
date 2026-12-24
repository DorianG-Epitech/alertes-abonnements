import crypto from "node:crypto";

const SECRET = process.env.APP_SIGNING_SECRET || "dev-ephemeral-signing-secret-change-in-prod";

const memorySubscribers = new Map();

export function signToken(payloadObj) {
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString("base64url");
  const sig = crypto.createHmac("sha256", SECRET).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyToken(token) {
  if (!token || !token.includes(".")) return null;
  const [payload, sig] = token.split(".");
  const expected = crypto.createHmac("sha256", SECRET).update(payload).digest("base64url");
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

async function upstashCommand(cmdArray) {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmdArray),
  });
  if (!res.ok) throw new Error(`Upstash HTTP ${res.status}`);
  return await res.json();
}

export async function saveSubscriber({ idea, email, keyword = "", sector = "it", consent = false }) {
  if (!consent) throw new Error("Consentement RGPD requis");
  const normalizedEmail = String(email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error("Adresse e-mail invalide");
  }
  const record = {
    idea: Number(idea),
    email: normalizedEmail,
    keyword: String(keyword || "").trim().slice(0, 80),
    sector: String(sector || "it").trim().slice(0, 30),
    consentAt: new Date().toISOString(),
    active: true,
  };
  const key = `sub:${record.idea}:${record.email}`;
  memorySubscribers.set(key, record);
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    await upstashCommand(["HSET", `subs:${record.idea}`, record.email, JSON.stringify(record)]);
  }
  const unsubscribeToken = signToken({ action: "unsub", idea: record.idea, email: record.email });
  return { record, unsubscribeToken, persistence: process.env.UPSTASH_REDIS_REST_URL ? "upstash" : "memory+signed-token" };
}

export async function removeSubscriber({ idea, email }) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const key = `sub:${Number(idea)}:${normalizedEmail}`;
  memorySubscribers.delete(key);
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    await upstashCommand(["HDEL", `subs:${Number(idea)}`, normalizedEmail]);
  }
  return { removed: true, idea: Number(idea), email: normalizedEmail };
}

export async function listSubscribers(idea) {
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    const resp = await upstashCommand(["HVALS", `subs:${Number(idea)}`]);
    return (resp?.result || []).map((s) => JSON.parse(s)).filter((r) => r.active);
  }
  return Array.from(memorySubscribers.values()).filter((r) => r.idea === Number(idea) && r.active);
}