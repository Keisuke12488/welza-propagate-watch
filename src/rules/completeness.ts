import type { ProjectRow, ProjectState, DetectedAlert } from "../lib/types";
import { determineBallHolder } from "./ball-holder";
import {
  isShootingInFuture,
  isPreReviewPhase,
  isTerminalStatus,
  isWithin48Hours,
} from "./exceptions";
import { supabase } from "../lib/supabase";

// B1: O列=承認済みだが撮影日が空（48時間未経過なら除外）
function checkB1(
  project: ProjectRow,
  state: ProjectState
): DetectedAlert | null {
  if (project.scriptStatus !== "承認済み") return null;
  if (project.shootingDate) return null;
  if (isWithin48Hours(state.script_status_changed_at)) return null;

  return {
    dbId: project.dbId,
    ruleId: "B1",
    ruleCategory: "completeness",
    payload: {
      client: project.client,
      title: project.title,
      cd: project.cd,
      editor: project.editor,
      scriptStatus: project.scriptStatus,
      editStatus: project.editStatus,
      ballHolder: determineBallHolder(project),
      description: "台本承認済みだが撮影日が未設定",
      spreadsheetUrl: project.spreadsheetUrl,
    },
  };
}

// B2: 撮影日が過去なのに素材URLが空（撮影日が未来なら除外）
function checkB2(project: ProjectRow): DetectedAlert | null {
  if (!project.shootingDate) return null;
  if (isShootingInFuture(project)) return null;
  if (project.materialUrl) return null;

  return {
    dbId: project.dbId,
    ruleId: "B2",
    ruleCategory: "completeness",
    payload: {
      client: project.client,
      title: project.title,
      cd: project.cd,
      editor: project.editor,
      scriptStatus: project.scriptStatus,
      editStatus: project.editStatus,
      ballHolder: determineBallHolder(project),
      description: "撮影日が過去だが素材URLが未設定",
      spreadsheetUrl: project.spreadsheetUrl,
    },
  };
}

// B3: 撮影日確定なのに撮影モデルが空（撮影日未確定なら除外）
function checkB3(project: ProjectRow): DetectedAlert | null {
  if (!project.shootingDate) return null;
  if (project.shootingModel) return null;

  return {
    dbId: project.dbId,
    ruleId: "B3",
    ruleCategory: "completeness",
    payload: {
      client: project.client,
      title: project.title,
      cd: project.cd,
      editor: project.editor,
      scriptStatus: project.scriptStatus,
      editStatus: project.editStatus,
      ballHolder: determineBallHolder(project),
      description: "撮影日確定だが撮影モデルが未設定",
      spreadsheetUrl: project.spreadsheetUrl,
    },
  };
}

// B4: クライアント名空欄（除外条件なし）
function checkB4(project: ProjectRow): DetectedAlert | null {
  if (project.client) return null;

  return {
    dbId: project.dbId,
    ruleId: "B4",
    ruleCategory: "completeness",
    payload: {
      client: "",
      title: project.title,
      cd: project.cd,
      editor: project.editor,
      scriptStatus: project.scriptStatus,
      editStatus: project.editStatus,
      ballHolder: determineBallHolder(project),
      description: "クライアント名が空欄",
      spreadsheetUrl: project.spreadsheetUrl,
    },
  };
}

// 全完成度ベースルールを実行
export async function runCompletenessRules(
  projects: ProjectRow[]
): Promise<DetectedAlert[]> {
  const alerts: DetectedAlert[] = [];

  // 案件ごとのDB状態を取得
  const dbIds = projects.map((p) => p.dbId);
  const { data: states } = await supabase
    .from("project_states")
    .select("*")
    .in("db_id", dbIds);

  const stateMap = new Map<string, ProjectState>();
  if (states) {
    for (const s of states) {
      stateMap.set(s.db_id, s as ProjectState);
    }
  }

  for (const project of projects) {
    if (isTerminalStatus(project)) continue;
    // レビュー前段階は多くのチェックを除外
    if (isPreReviewPhase(project)) continue;

    const state = stateMap.get(project.dbId);

    // B1: 承認済みだが撮影日空
    if (state) {
      const b1 = checkB1(project, state);
      if (b1) alerts.push(b1);
    }

    // B2: 撮影日が過去だが素材URL空
    const b2 = checkB2(project);
    if (b2) alerts.push(b2);

    // B3: 撮影日確定だが撮影モデル空
    const b3 = checkB3(project);
    if (b3) alerts.push(b3);

    // B4: クライアント名空欄
    const b4 = checkB4(project);
    if (b4) alerts.push(b4);
  }

  return alerts;
}
