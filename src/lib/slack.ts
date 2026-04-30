import { WebClient } from "@slack/web-api";
import type { AlertPayload } from "./types";

let slackClient: WebClient | null = null;

function getClient(): WebClient {
  if (!slackClient) {
    const token = process.env.SLACK_BOT_TOKEN;
    if (!token) {
      throw new Error("SLACK_BOT_TOKEN を設定してください");
    }
    slackClient = new WebClient(token);
  }
  return slackClient;
}

function getTargetUserId(): string {
  const userId = process.env.SLACK_TARGET_USER_ID;
  if (!userId) {
    throw new Error("SLACK_TARGET_USER_ID を設定してください");
  }
  return userId;
}

// アラート通知をDMで送信
export async function sendAlert(
  alertId: number,
  payload: AlertPayload
): Promise<string> {
  const client = getClient();
  const userId = getTargetUserId();

  // DMチャンネルを開く
  const conversation = await client.conversations.open({ users: userId });
  const channelId = conversation.channel?.id;
  if (!channelId) {
    throw new Error("DMチャンネルを開けませんでした");
  }

  const elapsed = payload.elapsedHours
    ? `${Math.floor(payload.elapsedHours / 24)}日${payload.elapsedHours % 24}時間`
    : "不明";
  const threshold = payload.thresholdHours
    ? `${Math.floor(payload.thresholdHours / 24)}日`
    : "";

  // 通知文面を組み立て
  const lines = [
    `*[${payload.client}] ${payload.title}*`,
    `ステータス: ${payload.scriptStatus ? `O列=${payload.scriptStatus}` : ""}${payload.editStatus ? ` / AA列=${payload.editStatus}` : ""}`,
    `🎯 ボール保持者: ${payload.ballHolder.role}（${payload.ballHolder.name}）`,
    `担当CD: ${payload.cd}`,
  ];

  if (payload.elapsedHours !== undefined) {
    lines.push(`経過: ${elapsed}${threshold ? `（閾値${threshold}）` : ""}`);
  }

  lines.push(`説明: ${payload.description}`);

  if (payload.attendanceInfo) {
    lines.push(`出勤予定: ${payload.attendanceInfo}`);
  }

  lines.push(`<${payload.spreadsheetUrl}|スプシで開く>`);

  const result = await client.chat.postMessage({
    channel: channelId,
    text: lines.join("\n"),
    blocks: [
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: lines.join("\n"),
        },
      },
      {
        type: "actions",
        elements: [
          {
            type: "button",
            text: { type: "plain_text", text: "対応した" },
            action_id: "alert_acted",
            value: String(alertId),
            style: "primary",
          },
          {
            type: "button",
            text: { type: "plain_text", text: "無視" },
            action_id: "alert_ignored",
            value: String(alertId),
          },
          {
            type: "button",
            text: { type: "plain_text", text: "後で" },
            action_id: "alert_later",
            value: String(alertId),
          },
        ],
      },
    ],
  });

  return result.ts ?? "";
}

// 日次サマリーをDMで送信
export async function sendDailySummary(
  summaryText: string
): Promise<string> {
  const client = getClient();
  const userId = getTargetUserId();

  const conversation = await client.conversations.open({ users: userId });
  const channelId = conversation.channel?.id;
  if (!channelId) {
    throw new Error("DMチャンネルを開けませんでした");
  }

  const result = await client.chat.postMessage({
    channel: channelId,
    text: summaryText,
    blocks: [
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: summaryText,
        },
      },
    ],
  });

  return result.ts ?? "";
}
