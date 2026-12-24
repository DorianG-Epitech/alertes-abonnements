export default function handler(req, res) {
  res.status(200).json({
    ok: true,
    service: "alertes-abonnements",
    ideas: [73, 74, 75, 76, 77, 78, 79, 80],
    configured: {
      resend: Boolean(process.env.RESEND_API_KEY),
      upstash: Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN),
      telegram: Boolean(process.env.TELEGRAM_BOT_TOKEN),
      discord: Boolean(process.env.DISCORD_PUBLIC_KEY),
      amazonAffiliate: Boolean(process.env.AMAZON_AFFILIATE_TAG),
    },
    timestamp: new Date().toISOString(),
  });
}
