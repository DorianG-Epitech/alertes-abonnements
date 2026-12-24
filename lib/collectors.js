// Real public data collectors for ideas 73–80 (100% public open data & official APIs)

const DEFAULT_TIMEOUT_MS = 10000;

async function fetchJson(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || DEFAULT_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        "User-Agent": "VeilleAlertesBot/1.0 (+https://alertes-abonnements.vercel.app)",
        ...(options.headers || {}),
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchText(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || DEFAULT_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        "User-Agent": "VeilleAlertesBot/1.0 (+https://alertes-abonnements.vercel.app)",
        ...(options.headers || {}),
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function decodeXmlEntities(str = "") {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseRssItems(xml, limit = 10) {
  const items = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  let match;
  while ((match = itemRegex.exec(xml)) !== null && items.length < limit) {
    const block = match[1];
    const getTag = (tag) => {
      const m = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i").exec(block);
      return m ? decodeXmlEntities(m[1]) : "";
    };
    items.push({
      title: getTag("title"),
      link: getTag("link"),
      pubDate: getTag("pubDate"),
      description: getTag("description").slice(0, 220),
    });
  }
  return items;
}

// ============================================================
// IDEA 73 & 80: Public Procurement (BOAMP + TED + UK Contracts Finder)
// ============================================================
export async function fetchBoampTenders({ query = "", limit = 6 } = {}) {
  const params = new URLSearchParams({
    limit: String(limit),
    order_by: "dateparution desc",
  });
  if (query.trim()) {
    const safe = query.replace(/["\\]/g, " ").trim();
    params.set("where", `search(objet, "${safe}") OR search(nomacheteur, "${safe}")`);
  }
  const url = `https://boamp-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/boamp/records?${params}`;
  const data = await fetchJson(url);
  return (data.results || []).map((r) => ({
    source: "BOAMP (France)",
    id: r.idweb || r.id,
    title: r.objet || "Avis sans titre",
    buyer: r.nomacheteur || "Acheteur public",
    country: "FR",
    publishedAt: r.dateparution || null,
    deadline: r.datelimitereponse || null,
    url: r.url_avis || (r.idweb ? `https://www.boamp.fr/pages/avis/?q=idweb:%22${r.idweb}%22` : "https://www.boamp.fr"),
  }));
}

export async function fetchTedTenders({ query = "", limit = 5 } = {}) {
  const safe = query.replace(/["\\]/g, " ").trim();
  const expertQuery = safe
    ? `notice-title ~ "${safe}" OR buyer-name ~ "${safe}"`
    : "publication-date >= 20261201";
  const data = await fetchJson("https://api.ted.europa.eu/v3/notices/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      query: expertQuery,
      fields: [
        "publication-number",
        "publication-date",
        "notice-title",
        "buyer-name",
        "buyer-country",
        "deadline-receipt-tender-date-lot",
        "links",
      ],
      limit,
      page: 1,
    }),
  });
  return (data.notices || []).map((n) => {
    const titleObj = n["notice-title"] || {};
    const title = titleObj.fra || titleObj.eng || Object.values(titleObj)[0] || n["publication-number"];
    const buyerObj = n["buyer-name"] || {};
    const buyerArr = buyerObj.fra || buyerObj.eng || Object.values(buyerObj)[0] || [];
    const htmlLinks = n.links?.html || {};
    return {
      source: "TED (Union Européenne)",
      id: n["publication-number"],
      title,
      buyer: Array.isArray(buyerArr) ? buyerArr[0] : String(buyerArr || "Acheteur UE"),
      country: Array.isArray(n["buyer-country"]) ? n["buyer-country"][0] : "EU",
      publishedAt: n["publication-date"] || null,
      deadline: Array.isArray(n["deadline-receipt-tender-date-lot"]) ? n["deadline-receipt-tender-date-lot"][0] : null,
      url: htmlLinks.FRA || htmlLinks.ENG || Object.values(htmlLinks)[0] || `https://ted.europa.eu/en/notice/-/detail/${n["publication-number"]}`,
    };
  });
}

export async function fetchUkTenders({ query = "", limit = 5 } = {}) {
  const params = new URLSearchParams({ size: String(limit) });
  if (query.trim()) params.set("keyword", query.trim());
  const url = `https://www.contractsfinder.service.gov.uk/Published/Notices/OCDS/Search?${params}`;
  const data = await fetchJson(url);
  return (data.releases || []).slice(0, limit).map((rel) => ({
    source: "UK Contracts Finder",
    id: rel.ocid || rel.id,
    title: rel.tender?.title || "UK Tender",
    buyer: rel.buyer?.name || "UK Public Buyer",
    country: "GB",
    publishedAt: rel.date || rel.tender?.datePublished || null,
    deadline: rel.tender?.tenderPeriod?.endDate || null,
    url: rel.tender?.id ? `https://www.contractsfinder.service.gov.uk/Notice/${rel.tender.id}` : "https://www.contractsfinder.service.gov.uk/",
  }));
}

export async function collectTenders({ query = "", limitPerSource = 4 } = {}) {
  const settled = await Promise.allSettled([
    fetchBoampTenders({ query, limit: limitPerSource }),
    fetchTedTenders({ query, limit: limitPerSource }),
    fetchUkTenders({ query, limit: limitPerSource }),
  ]);
  const items = [];
  const sourcesStatus = [];
  const names = ["BOAMP", "TED", "UK Contracts Finder"];
  settled.forEach((res, idx) => {
    if (res.status === "fulfilled") {
      items.push(...res.value);
      sourcesStatus.push({ source: names[idx], ok: true, count: res.value.length });
    } else {
      sourcesStatus.push({ source: names[idx], ok: false, error: res.reason?.message || "error" });
    }
  });
  return {
    idea: 73,
    query: query || "(tous secteurs)",
    fetchedAt: new Date().toISOString(),
    sourcesStatus,
    count: items.length,
    items,
  };
}

// ============================================================
// IDEA 74: Crypto Price Alerts (Kraken primary + Coinbase fallback)
// Informational only — NOT investment advice
// ============================================================
const KRAKEN_PAIRS = {
  BTC: "XXBTZEUR",
  ETH: "XETHZEUR",
  SOL: "SOLEUR",
  ADA: "ADAEUR",
  XRP: "XXRPZEUR",
};

export async function collectCryptoPrices(symbols = ["BTC", "ETH", "SOL"]) {
  const upper = symbols.map((s) => s.toUpperCase()).filter((s) => KRAKEN_PAIRS[s]);
  const target = upper.length ? upper : ["BTC", "ETH", "SOL"];
  const pairParam = target.map((s) => KRAKEN_PAIRS[s]).join(",");
  let prices = [];
  let source = "Kraken Public Spot API";
  try {
    const data = await fetchJson(`https://api.kraken.com/0/public/Ticker?pair=${pairParam}`);
    const result = data.result || {};
    for (const sym of target) {
      const k = KRAKEN_PAIRS[sym];
      const entry = result[k];
      if (!entry) continue;
      const last = Number(entry.c?.[0] || 0);
      const open = Number(entry.o || last);
      const changePct = open > 0 ? ((last - open) / open) * 100 : 0;
      prices.push({
        symbol: sym,
        pair: `${sym}/EUR`,
        priceEur: Number(last.toFixed(2)),
        high24hEur: Number(Number(entry.h?.[1] || last).toFixed(2)),
        low24hEur: Number(Number(entry.l?.[1] || last).toFixed(2)),
        change24hPct: Number(changePct.toFixed(2)),
        volume24h: Number(Number(entry.v?.[1] || 0).toFixed(2)),
      });
    }
  } catch {
    source = "Coinbase Public Spot API";
    const settled = await Promise.allSettled(
      target.map((sym) => fetchJson(`https://api.coinbase.com/v2/prices/${sym}-EUR/spot`))
    );
    settled.forEach((res, idx) => {
      if (res.status === "fulfilled" && res.value?.data?.amount) {
        prices.push({
          symbol: target[idx],
          pair: `${target[idx]}/EUR`,
          priceEur: Number(Number(res.value.data.amount).toFixed(2)),
          high24hEur: null,
          low24hEur: null,
          change24hPct: null,
          volume24h: null,
        });
      }
    });
  }
  return {
    idea: 74,
    source,
    fetchedAt: new Date().toISOString(),
    disclaimer:
      "Données de marché fournies à titre purement informatif. Ceci ne constitue ni un conseil en investissement, ni une recommandation financière.",
    count: prices.length,
    items: prices,
  };
}

// ============================================================
// IDEA 76: Price Drop Alerts with Affiliate Link Tagging (Dealabs RSS)
// ============================================================
export function appendAffiliateTag(rawUrl, amazonTag = process.env.AMAZON_AFFILIATE_TAG || "") {
  if (!rawUrl || !amazonTag) return rawUrl;
  try {
    const u = new URL(rawUrl);
    if (u.hostname.includes("amazon.")) {
      u.searchParams.set("tag", amazonTag);
      return u.toString();
    }
    return rawUrl;
  } catch {
    return rawUrl;
  }
}

export async function collectPriceDrops({ query = "", limit = 8 } = {}) {
  const xml = await fetchText("https://www.dealabs.com/rss/hot");
  let items = parseRssItems(xml, 25).map((it) => ({
    source: "Dealabs RSS (public)",
    title: it.title,
    url: appendAffiliateTag(it.link),
    publishedAt: it.pubDate,
    summary: it.description,
    affiliateReady: Boolean(process.env.AMAZON_AFFILIATE_TAG),
  }));
  if (query.trim()) {
    const q = query.trim().toLowerCase();
    items = items.filter(
      (it) => it.title.toLowerCase().includes(q) || it.summary.toLowerCase().includes(q)
    );
  }
  items = items.slice(0, limit);
  return {
    idea: 76,
    query: query || "(tous bons plans)",
    fetchedAt: new Date().toISOString(),
    disclosure: "Certains liens peuvent être des liens affiliés (sans surcoût pour l'acheteur).",
    count: items.length,
    items,
  };
}

// ============================================================
// IDEA 77: BODACC Legal Notices Alerts (Official French Open Data)
// ============================================================
export async function collectBodaccNotices({ query = "", limit = 8 } = {}) {
  const params = new URLSearchParams({
    limit: String(limit),
    order_by: "dateparution desc",
  });
  if (query.trim()) {
    const safe = query.replace(/["\\]/g, " ").trim();
    if (/^\d{9}$/.test(safe)) {
      params.set("where", `registre like "%${safe}%"`);
    } else {
      params.set("where", `search(commercant, "${safe}") OR search(ville, "${safe}")`);
    }
  }
  const url = `https://bodacc-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/annonces-commerciales/records?${params}`;
  const data = await fetchJson(url);
  const items = (data.results || []).map((r) => ({
    source: "BODACC (DILA Open Data)",
    id: r.id,
    company: r.commercant || "Entreprise non précisée",
    type: r.familleavis_lib || r.typeavis_lib || "Annonce légale",
    city: r.ville || "",
    department: r.numerodepartement || "",
    siren: Array.isArray(r.registre) ? r.registre[0] : r.registre || "",
    publishedAt: r.dateparution || null,
    url: r.url_complete || "https://www.bodacc.fr",
  }));
  return {
    idea: 77,
    query: query || "(dernières annonces France)",
    fetchedAt: new Date().toISOString(),
    totalInDataset: data.total_count || null,
    count: items.length,
    items,
  };
}

// ============================================================
// IDEA 78: Tech Internships & Junior Alerts (Arbeitnow + Remotive)
// ============================================================
export async function collectTechInternships({ query = "", limit = 8 } = {}) {
  const [arbeitRes, remotiveRes] = await Promise.allSettled([
    fetchJson("https://www.arbeitnow.com/api/job-board-api?page=1"),
    fetchJson("https://remotive.com/api/remote-jobs?category=software-dev&limit=25"),
  ]);

  const combined = [];
  const internRegex = /intern|stage|stagiaire|junior|working student|werkstudent|trainee|apprentice|alternan|studium|entry/i;

  if (arbeitRes.status === "fulfilled") {
    for (const j of arbeitRes.value?.data || []) {
      const text = `${j.title} ${(j.tags || []).join(" ")}`;
      combined.push({
        source: "Arbeitnow API",
        title: j.title,
        company: j.company_name,
        location: j.location || (j.remote ? "Remote" : "Europe"),
        remote: Boolean(j.remote),
        isInternshipOrJunior: internRegex.test(text),
        publishedAt: j.created_at ? new Date(j.created_at * 1000).toISOString().slice(0, 10) : null,
        url: j.url,
      });
    }
  }

  if (remotiveRes.status === "fulfilled") {
    for (const j of remotiveRes.value?.jobs || []) {
      const text = `${j.title} ${(j.tags || []).join(" ")}`;
      combined.push({
        source: "Remotive API",
        title: j.title,
        company: j.company_name,
        location: j.candidate_required_location || "Remote",
        remote: true,
        isInternshipOrJunior: internRegex.test(text),
        publishedAt: j.publication_date ? j.publication_date.slice(0, 10) : null,
        url: j.url,
      });
    }
  }

  let filtered = combined;
  if (query.trim()) {
    const q = query.trim().toLowerCase();
    filtered = filtered.filter(
      (j) =>
        j.title.toLowerCase().includes(q) ||
        j.company.toLowerCase().includes(q) ||
        j.location.toLowerCase().includes(q)
    );
  }
  // Prioritize internships & junior roles first
  filtered.sort((a, b) => Number(b.isInternshipOrJunior) - Number(a.isInternshipOrJunior));
  const items = filtered.slice(0, limit);

  return {
    idea: 78,
    query: query || "(stages & offres tech juniors Europe/Remote)",
    fetchedAt: new Date().toISOString(),
    count: items.length,
    items,
  };
}

// ============================================================
// IDEA 79: Automated AI Newsletter (HF Daily Papers + HN AI + ArXiv cs.AI)
// ============================================================
export async function collectAiNewsletter({ limitPerSource = 4 } = {}) {
  const [hfRes, hnRes, arxivRes] = await Promise.allSettled([
    fetchJson(`https://huggingface.co/api/daily_papers?limit=${limitPerSource}`),
    fetchJson(
      `https://hn.algolia.com/api/v1/search_by_date?query=AI+OR+LLM&tags=story&numericFilters=points>20&hitsPerPage=${limitPerSource}`
    ),
    fetchText(
      `https://export.arxiv.org/api/query?search_query=cat:cs.AI&sortBy=submittedDate&sortOrder=descending&max_results=${limitPerSource}`
    ),
  ]);

  const sections = {
    papers: [],
    community: [],
    research: [],
  };

  if (hfRes.status === "fulfilled" && Array.isArray(hfRes.value)) {
    sections.papers = hfRes.value.slice(0, limitPerSource).map((p) => ({
      source: "Hugging Face Daily Papers",
      title: p.title || p.paper?.title || "Paper",
      summary: (p.paper?.summary || "").replace(/\s+/g, " ").slice(0, 200),
      upvotes: p.paper?.upvotes || 0,
      url: p.paper?.id ? `https://huggingface.co/papers/${p.paper.id}` : "https://huggingface.co/papers",
    }));
  }

  if (hnRes.status === "fulfilled") {
    sections.community = (hnRes.value?.hits || []).slice(0, limitPerSource).map((h) => ({
      source: "Hacker News",
      title: h.title,
      points: h.points,
      comments: h.num_comments,
      url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
    }));
  }

  if (arxivRes.status === "fulfilled") {
    const entryRegex = /<entry>([\s\S]*?)<\/entry>/gi;
    let m;
    while ((m = entryRegex.exec(arxivRes.value)) !== null && sections.research.length < limitPerSource) {
      const block = m[1];
      const titleM = /<title>([\s\S]*?)<\/title>/i.exec(block);
      const idM = /<id>([\s\S]*?)<\/id>/i.exec(block);
      const sumM = /<summary>([\s\S]*?)<\/summary>/i.exec(block);
      sections.research.push({
        source: "ArXiv cs.AI",
        title: titleM ? decodeXmlEntities(titleM[1]) : "ArXiv Preprint",
        summary: sumM ? decodeXmlEntities(sumM[1]).slice(0, 200) : "",
        url: idM ? idM[1].trim() : "https://arxiv.org/list/cs.AI/recent",
      });
    }
  }

  return {
    idea: 79,
    issueDate: new Date().toISOString().slice(0, 10),
    fetchedAt: new Date().toISOString(),
    attribution: "Sources publiques : Hugging Face Daily Papers, Hacker News (Algolia API), ArXiv cs.AI.",
    totalItems: sections.papers.length + sections.community.length + sections.research.length,
    sections,
  };
}

// ============================================================
// IDEA 80: Sector Public Procurement Newsletter (IT, BTP, Energie, Sante)
// ============================================================
export const PROCUREMENT_SECTORS = {
  it: { label: "IT, Logiciels & Cybersécurité", query: "informatique" },
  btp: { label: "BTP, Travaux & Architecture", query: "travaux" },
  energie: { label: "Énergie & Environnement", query: "énergie" },
  sante: { label: "Santé & Médical", query: "santé" },
};

export async function collectSectorProcurementNewsletter({ sector = "it", limit = 5 } = {}) {
  const sec = PROCUREMENT_SECTORS[sector] || PROCUREMENT_SECTORS.it;
  const tenders = await collectTenders({ query: sec.query, limitPerSource: Math.min(limit, 3) });
  return {
    idea: 80,
    sectorKey: PROCUREMENT_SECTORS[sector] ? sector : "it",
    sectorLabel: sec.label,
    issueDate: new Date().toISOString().slice(0, 10),
    fetchedAt: new Date().toISOString(),
    attribution: "Sources officielles : BOAMP (France), TED (Union Européenne), UK Contracts Finder (Open Government Licence).",
    count: tenders.count,
    items: tenders.items.slice(0, limit * 2),
  };
}
