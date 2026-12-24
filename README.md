# Veille & Alertes Automatisées (Idées 73–80)

8 services d'alertes et newsletters automatisées basés uniquement sur des données publiques ouvertes (BOAMP, TED, UK Contracts Finder, BODACC, Kraken/Coinbase, Dealabs RSS, Arbeitnow, Remotive, Hugging Face Daily Papers, ArXiv cs.AI, Hacker News).

## Services inclus
- `/marches-publics` — **73. Alertes e-mail de marchés publics par mot-clé**
- `/crypto-telegram` — **74. Bot Telegram d'alertes crypto** (informatif uniquement, aucun conseil financier)
- `/discord-bot` — **75. Bot Discord VeilleBot** (HTTP Interactions serverless + vérification Ed25519)
- `/baisse-prix` — **76. Alertes de baisse de prix avec liens affiliés**
- `/bodacc` — **77. Sentinelle BODACC (annonces légales)**
- `/stages-tech` — **78. Radar Stages & Postes Juniors Tech**
- `/veille-ia` — **79. Newsletter automatique de veille IA**
- `/newsletter-marches` — **80. Newsletter marchés publics par secteur**

## Conformité & sécurité
- 100 % opt-in RGPD + lien de désinscription signé HMAC en un clic (`/api/unsubscribe`).
- Cron quotidien Vercel (`/api/cron/daily-digest`, 07:00 UTC) en mode `dry-run` tant que `RESEND_API_KEY` n'est pas configurée.
- Aucun conseil en investissement (disclaimer systématique sur les cours crypto).

## Tests bout-en-bout
```bash
npm test
```
