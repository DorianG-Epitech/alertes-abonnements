import {
  collectTenders,
  collectPriceDrops,
  collectBodaccNotices,
  collectTechInternships,
  collectAiNewsletter,
  collectSectorProcurementNewsletter,
} from "../../lib/collectors.js";
import { listSubscribers, signToken } from "../../lib/store.js";
import { renderDigestHtml, sendEmail } from "../../lib/email.js";

export default async function handler(req, res) {
  const dryRun = req.query.dryRun === "1" || !process.env.RESEND_API_KEY;
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.authorization || "";
  if (cronSecret && !dryRun && authHeader !== `Bearer ${cronSecret}`) {
    return res.status(401).json({ error: "Unauthorized cron invocation" });
  }

  const testEmail = String(req.query.testEmail || "test@example.invalid");
  const host = req.headers.host || "alertes-abonnements.vercel.app";
  const proto = host.includes("localhost") ? "http" : "https";

  const [tenders, deals, bodacc, stages, ai, sectorNews] = await Promise.all([
    collectTenders({ limitPerSource: 2 }),
    collectPriceDrops({ limit: 5 }),
    collectBodaccNotices({ limit: 5 }),
    collectTechInternships({ limit: 5 }),
    collectAiNewsletter({ limitPerSource: 3 }),
    collectSectorProcurementNewsletter({ sector: "it", limit: 3 }),
  ]);

  const digests = [
    {
      idea: 73,
      title: "Veille Marchés Publics (BOAMP / TED / UK)",
      items: tenders.items.map((t) => ({ meta: `${t.source} • ${t.buyer}`, title: t.title, url: t.url, detail: t.deadline ? `Date limite : ${t.deadline}` : "" })),
      attribution: "Sources : BOAMP, TED, UK Contracts Finder.",
    },
    {
      idea: 76,
      title: "Radar Baisse de Prix du jour",
      items: deals.items.map((d) => ({ meta: d.source, title: d.title, url: d.url, detail: d.summary })),
      disclaimer: deals.disclosure,
    },
    {
      idea: 77,
      title: "Sentinelle Annonces Légales BODACC",
      items: bodacc.items.map((b) => ({ meta: `${b.type} • ${b.city}`, title: b.company, url: b.url, detail: b.siren ? `SIREN : ${b.siren}` : "" })),
      attribution: "Source : BODACC Open Data (DILA).",
    },
    {
      idea: 78,
      title: "Radar Stages & Offres Tech Juniors",
      items: stages.items.map((s) => ({ meta: `${s.company} • ${s.location}`, title: s.title, url: s.url })),
      attribution: "Sources : Arbeitnow, Remotive.",
    },
    {
      idea: 79,
      title: `Brief Veille IA — ${ai.issueDate}`,
      items: [
        ...ai.sections.papers.map((p) => ({ meta: p.source, title: p.title, url: p.url, detail: p.summary })),
        ...ai.sections.community.map((c) => ({ meta: `${c.source} (${c.points} pts)`, title: c.title, url: c.url })),
      ],
      attribution: ai.attribution,
    },
    {
      idea: 80,
      title: `Newsletter Marchés Publics — ${sectorNews.sectorLabel}`,
      items: sectorNews.items.map((t) => ({ meta: `${t.source} • ${t.buyer}`, title: t.title, url: t.url })),
      attribution: sectorNews.attribution,
    },
  ];

  const report = [];
  for (const d of digests) {
    const subs = await listSubscribers(d.idea);
    const targets = subs.length ? subs.map((s) => s.email) : [testEmail];
    const results = [];
    for (const to of targets) {
      const token = signToken({ action: "unsub", idea: d.idea, email: to });
      const html = renderDigestHtml({
        title: d.title,
        subtitle: `Édition automatique du ${new Date().toISOString().slice(0, 10)}`,
        items: d.items,
        attribution: d.attribution || "",
        disclaimer: d.disclaimer || "",
        unsubscribeUrl: `${proto}://${host}/api/unsubscribe?token=${encodeURIComponent(token)}`,
      });
      const r = await sendEmail({ to, subject: d.title, html, dryRun });
      results.push(r);
    }
    report.push({ idea: d.idea, title: d.title, itemCount: d.items.length, deliveries: results });
  }

  return res.status(200).json({ ok: true, dryRun, ranAt: new Date().toISOString(), report });
}
