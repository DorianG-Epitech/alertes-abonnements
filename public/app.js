async function loadPreview(idea, query = "", sector = "it") {
  const listEl = document.getElementById("preview-list");
  const metaEl = document.getElementById("preview-meta");
  if (!listEl) return;
  listEl.innerHTML = '<li class="item">Chargement des données publiques en direct...</li>';
  try {
    const params = new URLSearchParams({ idea: String(idea) });
    if (query) params.set("q", query);
    if (sector) params.set("sector", sector);
    const res = await fetch("/api/preview?" + params.toString());
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || data.error || "Erreur API");

    let items = [];
    if (idea === 79 && data.sections) {
      items = [
        ...(data.sections.papers || []).map((p) => ({ meta: p.source, title: p.title, url: p.url, desc: p.summary })),
        ...(data.sections.community || []).map((c) => ({ meta: c.source + " • " + c.points + " pts", title: c.title, url: c.url })),
        ...(data.sections.research || []).map((r) => ({ meta: r.source, title: r.title, url: r.url, desc: r.summary })),
      ];
    } else if (idea === 74) {
      items = (data.items || []).map((p) => ({
        meta: data.source + (p.change24hPct !== null ? " • 24h : " + (p.change24hPct >= 0 ? "+" : "") + p.change24hPct + "%" : ""),
        title: p.pair + " — " + p.priceEur + " €",
        url: "#signup",
        desc: p.high24hEur ? "Plus haut 24h : " + p.high24hEur + " € • Plus bas 24h : " + p.low24hEur + " €" : "",
      }));
    } else if (idea === 75) {
      items = [
        ...(data.sampleCrypto || []).map((p) => ({ meta: "/crypto • Kraken", title: p.pair + " : " + p.priceEur + " €", url: "#commands" })),
        ...(data.sampleTenders || []).map((t) => ({ meta: "/tenders • " + t.source, title: t.title, url: t.url, desc: t.buyer })),
      ];
    } else {
      items = (data.items || []).map((it) => ({
        meta: [it.source, it.buyer || it.company || it.type, it.city || it.location || it.country, it.publishedAt].filter(Boolean).join(" • "),
        title: it.title || it.company,
        url: it.url || "#",
        desc: it.summary || (it.siren ? "SIREN : " + it.siren : "") || (it.deadline ? "Date limite : " + it.deadline : ""),
      }));
    }

    if (metaEl) {
      metaEl.textContent = items.length + " éléments récupérés en direct à " + new Date(data.fetchedAt || Date.now()).toLocaleTimeString("fr-FR");
    }
    listEl.innerHTML = items.length
      ? items.map((it) =>
          '<li class="item">' +
          '<div class="item-meta">' + escapeHtml(it.meta || "") + '</div>' +
          '<div class="item-title"><a href="' + escapeHtml(it.url || "#") + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(it.title || "") + '</a></div>' +
          (it.desc ? '<div class="item-desc">' + escapeHtml(it.desc) + '</div>' : '') +
          '</li>'
        ).join("")
      : '<li class="item">Aucun résultat pour ce filtre. Essayez un autre mot-clé.</li>';
  } catch (err) {
    listEl.innerHTML = '<li class="item">Impossible de charger l\'aperçu : ' + escapeHtml(err.message) + '</li>';
  }
}

function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

document.addEventListener("DOMContentLoaded", () => {
  const idea = Number(document.body.dataset.idea || 0);
  if (idea) loadPreview(idea);

  const filterForm = document.getElementById("filter-form");
  if (filterForm) {
    filterForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const q = document.getElementById("filter-q")?.value || "";
      const sector = document.getElementById("filter-sector")?.value || "it";
      loadPreview(idea, q, sector);
    });
  }

  const signupForm = document.getElementById("signup-form");
  if (signupForm) {
    signupForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const msg = document.getElementById("signup-status");
      msg.className = "status-msg";
      const payload = {
        idea,
        email: document.getElementById("email")?.value,
        keyword: document.getElementById("keyword")?.value || "",
        sector: document.getElementById("sector")?.value || "it",
        consent: document.getElementById("consent")?.checked,
      };
      try {
        const res = await fetch("/api/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Erreur d'inscription");
        msg.className = "status-msg ok";
        msg.textContent = "Inscription opt-in enregistrée (" + data.emailDelivery.mode + "). Lien de désinscription prêt.";
        signupForm.reset();
      } catch (err) {
        msg.className = "status-msg err";
        msg.textContent = err.message;
      }
    });
  }
});
