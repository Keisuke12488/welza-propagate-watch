import type { NextApiRequest, NextApiResponse } from "next";
import crypto from "crypto";
import { supabase } from "../../../lib/supabase";
import type { SlackInteractionPayload } from "../../../lib/types";

// Slackの署名検証
function verifySlackSignature(
  signingSecret: string,
  timestamp: string,
  body: string,
  signature: string
): boolean {
  const baseString = `v0:${timestamp}:${body}`;
  const hmac = crypto.createHmac("sha256", signingSecret);
  hmac.update(baseString);
  const computed = `v0=${hmac.digest("hex")}`;
  return crypto.timingSafeEqual(
    Buffer.from(computed),
    Buffer.from(signature)
  );
}

// bodyParserを無効化（Slack署名検証のためrawボディが必要）
export const config = {
  api: {
    bodyParser: false,
  },
};

// rawボディを取得
function getRawBody(req: NextApiRequest): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")));
    req.on("error", reject);
  });
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const rawBody = await getRawBody(req);

  // Slack署名検証
  const signingSecret = process.env.SLACK_SIGNING_SECRET;
  if (signingSecret) {
    const timestamp = req.headers["x-slack-request-timestamp"] as string;
    const signature = req.headers["x-slack-signature"] as string;

    if (!timestamp || !signature) {
      return res.status(400).json({ error: "Missing Slack headers" });
    }

    // リプレイ攻撃防止（5分以内）
    const now = Math.floor(Date.now() / 1000);
    if (Math.abs(now - parseInt(timestamp)) > 300) {
      return res.status(400).json({ error: "Request too old" });
    }

    if (!verifySlackSignature(signingSecret, timestamp, rawBody, signature)) {
      return res.status(400).json({ error: "Invalid signature" });
    }
  }

  // Slack interactiveペイロードをパース
  const params = new URLSearchParams(rawBody);
  const payloadStr = params.get("payload");
  if (!payloadStr) {
    return res.status(400).json({ error: "Missing payload" });
  }

  const payload: SlackInteractionPayload = JSON.parse(payloadStr);

  // ユーザーIDの確認（Kuwajima本人からのみ受け付け）
  const targetUserId = process.env.SLACK_TARGET_USER_ID;
  if (targetUserId && payload.user.id !== targetUserId) {
    return res.status(403).json({ error: "Forbidden" });
  }

  // ボタンアクションを処理
  for (const action of payload.actions) {
    const alertId = parseInt(action.value);
    if (isNaN(alertId)) continue;

    let response: string;
    switch (action.action_id) {
      case "alert_acted":
        response = "acted";
        break;
      case "alert_ignored":
        response = "ignored";
        break;
      case "alert_later":
        response = "later";
        break;
      default:
        continue;
    }

    // アラートの応答を記録
    await supabase
      .from("alerts")
      .update({
        user_response: response,
        user_response_at: new Date().toISOString(),
      })
      .eq("id", alertId);
  }

  // Slackには200を即座に返す
  return res.status(200).json({ ok: true });
}
