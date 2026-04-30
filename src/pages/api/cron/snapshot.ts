import type { NextApiRequest, NextApiResponse } from "next";
import { runSnapshot } from "../../../jobs/snapshot";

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
    const result = await runSnapshot();
    return res.status(200).json({
      ok: true,
      ...result,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("Snapshot cron error:", message);
    return res.status(500).json({ ok: false, error: message });
  }
}
