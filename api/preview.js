import {
  collectTenders,
  collectCryptoPrices,
  collectPriceDrops,
  collectBodaccNotices,
  collectTechInternships,
  collectAiNewsletter,
  collectSectorProcurementNewsletter,
} from "../lib/collectors.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=600");
  const idea = Number(req.query.idea || 73);
  const q = String(req.query.q || "");
  const sector = String(req.query.sector || "it");

  try {
    let data;
    switch (idea) {
      case 73:
        data = await collectTenders({ query: q, limitPerSource: 3 });
        break;
      case 74:
        data = await collectCryptoPrices(q ? q.split(",") : ["BTC", "ETH", "SOL"]);
        break;
      case 75: {
        const [tenders, crypto] = await Promise.all([
          collectTenders({ query: q, limitPerSource: 2 }),
          collectCryptoPrices(["BTC", "ETH", "SOL"]),
        ]);
        data = { idea: 75, fetchedAt: new Date().toISOString(), sampleTenders: tenders.items.slice(0, 3), sampleCrypto: crypto.items };
        break;
      }
      case 76:
        data = await collectPriceDrops({ query: q, limit: 8 });
        break;
      case 77:
        data = await collectBodaccNotices({ query: q, limit: 8 });
        break;
      case 78:
        data = await collectTechInternships({ query: q, limit: 8 });
        break;
      case 79:
        data = await collectAiNewsletter({ limitPerSource: 4 });
        break;
      case 80:
        data = await collectSectorProcurementNewsletter({ sector, limit: 4 });
        break;
      default:
        return res.status(400).json({ error: "Idea must be between 73 and 80" });
    }
    return res.status(200).json(data);
  } catch (err) {
    return res.status(502).json({ error: "Upstream public data error", message: err?.message || String(err) });
  }
}
