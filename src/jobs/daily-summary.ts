import { supabase } from "../lib/supabase";
import { sendDailySummary } from "../lib/slack";
import type { AlertRecord } from "../lib/types";

// 日次サマリーを生成して送信
export async function runDailySummary(): Promise<void> {
  // 過去24時間のアクティブアラートを取得
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const { data: alerts, error } = await supabase
    .from("alerts")
    .select("*")
    .gte("detected_at", since)
    .order("detected_at", { ascending: false });

  if (error) {
    throw new Error(`アラート取得エラー: ${error.message}`);
  }

  const typedAlerts = (alerts ?? []) as AlertRecord[];

  if (typedAlerts.length === 0) {
    await sendDailySummary("📋 *日次サマリー*\n\nアクティブなアラートはありません。");
    return;
  }

  // カテゴリ別に集計
  const timeBasedAlerts = typedAlerts.filter((a) => a.rule_category === "time-based");
  const completenessAlerts = typedAlerts.filter((a) => a.rule_category === "completeness");

  // 対応状態の集計
  const acted = typedAlerts.filter((a) => a.user_response === "acted").length;
  const ignored = typedAlerts.filter((a) => a.user_response === "ignored").length;
  const pending = typedAlerts.filter((a) => !a.user_response).length;

  // サマリー文面を構築
  const lines: string[] = [
    "📋 *日次サマリー*",
    "",
    `*アラート件数:* ${typedAlerts.length}件`,
    `  ⏱ 時間ベース: ${timeBasedAlerts.length}件`,
    `  📝 完成度ベース: ${completenessAlerts.length}件`,
    "",
    `*対応状況:*`,
    `  ✅ 対応済み: ${acted}件`,
    `  🔕 無視: ${ignored}件`,
    `  ⏳ 未対応: ${pending}件`,
  ];

  // 未対応アラートの詳細
  const pendingAlerts = typedAlerts.filter((a) => !a.user_response);
  if (pendingAlerts.length > 0) {
    lines.push("", "*未対応アラート:*");
    for (const alert of pendingAlerts.slice(0, 10)) {
      const payload = alert.payload;
      const ballInfo = payload.ballHolder
        ? `${payload.ballHolder.role}（${payload.ballHolder.name}）`
        : "";
      lines.push(
        `  • [${payload.client}] ${payload.title} — ${payload.description}` +
          (ballInfo ? ` (🎯 ${ballInfo})` : "")
      );
    }
    if (pendingAlerts.length > 10) {
      lines.push(`  ...他${pendingAlerts.length - 10}件`);
    }
  }

  await sendDailySummary(lines.join("\n"));
}
