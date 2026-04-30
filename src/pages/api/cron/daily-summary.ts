import type { NextApiRequest, NextApiResponse } from "next";
import { runDailySummary } from "../../../jobs/daily-summary";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  // Cron認証
  const authHeader = req.headers.authorization;
  const cronSecret = process.env.CRON_SECRET;

  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  if (req.method !== "GET" && req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    await runDailySummary();
    return res.status(200).json({
      ok: true,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("Daily summary cron error:", message);
    return res.status(500).json({ ok: false, error: message });
  }
}
