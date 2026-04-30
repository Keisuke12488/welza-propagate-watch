import { supabase } from "../lib/supabase";
import { sendAlert } from "../lib/slack";
import { getAttendanceInfo } from "../lib/attendance";
import type { DetectedAlert } from "../lib/types";

// 重複チェック: 同じ(db_id, rule_id)が今日すでに通知済みかどうか
async function isAlreadyAlerted(
  dbId: string,
  ruleId: string
): Promise<boolean> {
  const today = new Date().toISOString().split("T")[0];

  const { data } = await supabase
    .from("alerts")
    .select("id")
    .eq("db_id", dbId)
    .eq("rule_id", ruleId)
    .gte("detected_at", `${today}T00:00:00Z`)
    .limit(1);

  return (data?.length ?? 0) > 0;
}

// アラートを配信
export async function dispatchAlerts(
  alerts: DetectedAlert[]
): Promise<number> {
  let deliveredCount = 0;

  for (const alert of alerts) {
    // 重複チェック
    const alreadySent = await isAlreadyAlerted(alert.dbId, alert.ruleId);
    if (alreadySent) continue;

    // ボール保持者の出勤情報を付与
    const ballHolderName = alert.payload.ballHolder.name;
    if (ballHolderName && ballHolderName !== "不明") {
      // 「松岡・樫崎」のような複数名の場合は最初の名前で検索
      const firstName = ballHolderName.split("・")[0].split(" ")[0];
      alert.payload.attendanceInfo = await getAttendanceInfo(firstName);
    }

    // DBにアラート記録を挿入
    const { data: inserted, error } = await supabase
      .from("alerts")
      .insert({
        db_id: alert.dbId,
        rule_id: alert.ruleId,
        rule_category: alert.ruleCategory,
        payload: alert.payload,
      })
      .select("id")
      .single();

    if (error) {
      // 重複INDEXに引っかかった場合はスキップ
      if (error.code === "23505") continue;
      console.error(`アラート挿入エラー: ${error.message}`);
      continue;
    }

    // Slack送信
    try {
      await sendAlert(inserted.id, alert.payload);

      // 配信完了を記録
      await supabase
        .from("alerts")
        .update({ delivered_at: new Date().toISOString() })
        .eq("id", inserted.id);

      deliveredCount++;
    } catch (err) {
      console.error(`Slack送信エラー (alert ${inserted.id}):`, err);
    }
  }

  return deliveredCount;
}
