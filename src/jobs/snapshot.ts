import { supabase } from "../lib/supabase";
import { fetchProjects, fetchRawRows } from "../lib/sheets";
import { runTimeBasedRules } from "../rules/time-based";
import { runCompletenessRules } from "../rules/completeness";
import { dispatchAlerts } from "./alert-dispatch";
import type { ProjectRow } from "../lib/types";

// 案件状態をDBに同期し、ステータス変更を検知
async function syncProjectStates(projects: ProjectRow[]): Promise<void> {
  for (const project of projects) {
    // 現在のDB状態を取得
    const { data: existing } = await supabase
      .from("project_states")
      .select("*")
      .eq("db_id", project.dbId)
      .single();

    const now = new Date().toISOString();

    if (!existing) {
      // 新規案件: 初回挿入
      await supabase.from("project_states").insert({
        db_id: project.dbId,
        client: project.client,
        cd: project.cd,
        editor: project.editor,
        script_status: project.scriptStatus,
        edit_status: project.editStatus,
        raw: project.raw,
        script_status_changed_at: now,
        edit_status_changed_at: now,
        updated_at: now,
      });
    } else {
      // 既存案件: ステータス変更を検知してタイムスタンプ更新
      const updates: Record<string, unknown> = {
        client: project.client,
        cd: project.cd,
        editor: project.editor,
        script_status: project.scriptStatus,
        edit_status: project.editStatus,
        raw: project.raw,
        updated_at: now,
      };

      if (existing.script_status !== project.scriptStatus) {
        updates.script_status_changed_at = now;
      }
      if (existing.edit_status !== project.editStatus) {
        updates.edit_status_changed_at = now;
      }

      await supabase
        .from("project_states")
        .update(updates)
        .eq("db_id", project.dbId);
    }
  }
}

// 5分間隔スナップショットジョブ
export async function runSnapshot(): Promise<{
  rowCount: number;
  alertCount: number;
}> {
  const sheetId = process.env.PROPAGATE_SHEET_ID ?? "";

  // 1. スプシからデータ取得
  const projects = await fetchProjects();
  const rawData = await fetchRawRows();

  // 2. スナップショットをDB保存
  await supabase.from("snapshots").insert({
    sheet_id: sheetId,
    rows: rawData.rows,
    row_count: rawData.rowCount,
  });

  // 3. 案件状態を同期
  await syncProjectStates(projects);

  // 4. ルール実行
  const [timeAlerts, completenessAlerts] = await Promise.all([
    runTimeBasedRules(projects),
    runCompletenessRules(projects),
  ]);
  const allAlerts = [...timeAlerts, ...completenessAlerts];

  // 5. アラート配信
  const deliveredCount = await dispatchAlerts(allAlerts);

  return {
    rowCount: projects.length,
    alertCount: deliveredCount,
  };
}
