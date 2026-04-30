import type { ProjectRow, ProjectState, DetectedAlert } from "../lib/types";
import { determineBallHolder } from "./ball-holder";
import { isTerminalStatus } from "./exceptions";
import { supabase } from "../lib/supabase";

// 閾値定義（時間単位）
const THRESHOLDS = {
  A1: 48,       // レビュー中の停滞
  A2: 72,       // 修正中の停滞（3日）
  A3: 48,       // 確定の停滞（承認放置）
  A4: 120,      // 編集者作業中の停滞（5日）
  A5: 48,       // CD確認中の停滞（2日）
  A6: 72,       // 編集者修正中の停滞（3日）
  A7: 24,       // 撮影日確定後の編集者未アサイン
  A8_LIMIT: 10, // 編集者の同時担当案件上限
} as const;

// ステータス変更からの経過時間を計算
function elapsedHours(changedAt: string | null): number {
  if (!changedAt) return 0;
  const changed = new Date(changedAt);
  const now = new Date();
  return (now.getTime() - changed.getTime()) / (1000 * 60 * 60);
}

// A1: O列=レビュー中のまま停滞
function checkA1(project: ProjectRow, state: ProjectState): DetectedAlert | null {
  if (project.scriptStatus !== "レビュー中") return null;
  const hours = elapsedHours(state.script_status_changed_at);
  if (hours < THRESHOLDS.A1) return null;

  return {
    dbId: project.dbId,
    ruleId: "A1",
    ruleCategory: "time-based",
    payload: {
      client: project.client,
      title: project.title,
      cd: project.cd,
      editor: project.editor,
      scriptStatus: project.scriptStatus,
      editStatus: project.editStatus,
      ballHolder: determineBallHolder(project),
      description: `台本レビューが${Math.floor(hours)}時間停滞中`,
      elapsedHours: Math.floor(hours),
      thresholdHours: THRESHOLDS.A1,
      spreadsheetUrl: project.spreadsheetUrl,
    },
  };
}

// A2: O列=修正中のまま停滞
function checkA2(project: ProjectRow, state: ProjectState): DetectedAlert | null {
  if (project.scriptStatus !== "修正中") return null;
  const hours = elapsedHours(state.script_status_changed_at);
  if (hours < THRESHOLDS.A2) return null;

  return {
    dbId: project.dbId,
    ruleId: "A2",
    ruleCategory: "time-based",
    payload: {
      client: project.client,
      title: project.title,
      cd: project.cd,
      editor: project.editor,
      scriptStatus: project.scriptStatus,
      editStatus: project.editStatus,
      ballHolder: determineBallHolder(project),
      description: `台本修正が${Math.floor(hours)}時間停滞中`,
      elapsedHours: Math.floor(hours),
      thresholdHours: THRESHOLDS.A2,
      spreadsheetUrl: project.spreadsheetUrl,
    },
  };
}

// A3: O列=確定のまま停滞（承認放置）
function checkA3(project: ProjectRow, state: ProjectState): DetectedAlert | null {
  if (project.scriptStatus !== "確定") return null;
  const hours = elapsedHours(state.script_status_changed_at);
  if (hours < THRESHOLDS.A3) return null;

  return {
    dbId: project.dbId,
    ruleId: "A3",
    ruleCategory: "time-based",
    payload: {
      client: project.client,
      title: project.title,
      cd: project.cd,
      editor: project.editor,
      scriptStatus: project.scriptStatus,
      editStatus: project.editStatus,
      ballHolder: determineBallHolder(project),
      description: `承認待ちが${Math.floor(hours)}時間放置中`,
      elapsedHours: Math.floor(hours),
      thresholdHours: THRESHOLDS.A3,
      spreadsheetUrl: project.spreadsheetUrl,
    },
  };
}

// A4: AA列=編集者作業中のまま停滞
function checkA4(project: ProjectRow, state: ProjectState): DetectedAlert | null {
  if (project.editStatus !== "✏️ 編集者作業中") return null;
  const hours = elapsedHours(state.edit_status_changed_at);
  if (hours < THRESHOLDS.A4) return null;

  return {
    dbId: project.dbId,
    ruleId: "A4",
    ruleCategory: "time-based",
    payload: {
      client: project.client,
      title: project.title,
      cd: project.cd,
      editor: project.editor,
      scriptStatus: project.scriptStatus,
      editStatus: project.editStatus,
      ballHolder: determineBallHolder(project),
      description: `編集作業が${Math.floor(hours)}時間停滞中`,
      elapsedHours: Math.floor(hours),
      thresholdHours: THRESHOLDS.A4,
      spreadsheetUrl: project.spreadsheetUrl,
    },
  };
}

// A5: AA列=CD確認中のまま停滞
function checkA5(project: ProjectRow, state: ProjectState): DetectedAlert | null {
  if (project.editStatus !== "👁 CD確認中") return null;
  const hours = elapsedHours(state.edit_status_changed_at);
  if (hours < THRESHOLDS.A5) return null;

  return {
    dbId: project.dbId,
    ruleId: "A5",
    ruleCategory: "time-based",
    payload: {
      client: project.client,
      title: project.title,
      cd: project.cd,
      editor: project.editor,
      scriptStatus: project.scriptStatus,
      editStatus: project.editStatus,
      ballHolder: determineBallHolder(project),
      description: `CD確認が${Math.floor(hours)}時間停滞中`,
      elapsedHours: Math.floor(hours),
      thresholdHours: THRESHOLDS.A5,
      spreadsheetUrl: project.spreadsheetUrl,
    },
  };
}

// A6: AA列=編集者修正中のまま停滞
function checkA6(project: ProjectRow, state: ProjectState): DetectedAlert | null {
  if (project.editStatus !== "🔧 編集者修正中") return null;
  const hours = elapsedHours(state.edit_status_changed_at);
  if (hours < THRESHOLDS.A6) return null;

  return {
    dbId: project.dbId,
    ruleId: "A6",
    ruleCategory: "time-based",
    payload: {
      client: project.client,
      title: project.title,
      cd: project.cd,
      editor: project.editor,
      scriptStatus: project.scriptStatus,
      editStatus: project.editStatus,
      ballHolder: determineBallHolder(project),
      description: `編集者修正が${Math.floor(hours)}時間停滞中`,
      elapsedHours: Math.floor(hours),
      thresholdHours: THRESHOLDS.A6,
      spreadsheetUrl: project.spreadsheetUrl,
    },
  };
}

// A7: 撮影日確定後、編集者未アサイン
function checkA7(project: ProjectRow, state: ProjectState): DetectedAlert | null {
  if (!project.shootingDate || project.editor) return null;

  // 撮影日がいつ確定したかはupdated_atを基準にする
  const hours = elapsedHours(state.updated_at);
  if (hours < THRESHOLDS.A7) return null;

  return {
    dbId: project.dbId,
    ruleId: "A7",
    ruleCategory: "time-based",
    payload: {
      client: project.client,
      title: project.title,
      cd: project.cd,
      editor: "",
      scriptStatus: project.scriptStatus,
      editStatus: project.editStatus,
      ballHolder: { role: "担当CD", name: project.cd || "不明" },
      description: `撮影日確定後${Math.floor(hours)}時間経過、編集者未アサイン`,
      elapsedHours: Math.floor(hours),
      thresholdHours: THRESHOLDS.A7,
      spreadsheetUrl: project.spreadsheetUrl,
    },
  };
}

// A8: 編集者の同時担当案件超過
async function checkA8(
  projects: ProjectRow[]
): Promise<DetectedAlert[]> {
  // 編集者ごとにアクティブ案件数をカウント
  const editorCounts = new Map<string, ProjectRow[]>();

  for (const project of projects) {
    if (!project.editor) continue;
    if (isTerminalStatus(project)) continue;

    const list = editorCounts.get(project.editor) ?? [];
    list.push(project);
    editorCounts.set(project.editor, list);
  }

  const alerts: DetectedAlert[] = [];

  for (const [editor, editorProjects] of editorCounts) {
    if (editorProjects.length <= THRESHOLDS.A8_LIMIT) continue;

    // 超過している場合、最初の案件でアラートを出す
    const project = editorProjects[0];
    alerts.push({
      dbId: project.dbId,
      ruleId: "A8",
      ruleCategory: "time-based",
      payload: {
        client: project.client,
        title: project.title,
        cd: project.cd,
        editor,
        scriptStatus: project.scriptStatus,
        editStatus: project.editStatus,
        ballHolder: { role: "担当編集者", name: editor },
        description: `${editor}の同時担当案件が${editorProjects.length}本（上限${THRESHOLDS.A8_LIMIT}本）`,
        spreadsheetUrl: project.spreadsheetUrl,
      },
    });
  }

  return alerts;
}

// 全時間ベースルールを実行
export async function runTimeBasedRules(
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

  // A1〜A7を各案件に適用
  for (const project of projects) {
    if (isTerminalStatus(project)) continue;

    const state = stateMap.get(project.dbId);
    if (!state) continue;

    const checks = [checkA1, checkA2, checkA3, checkA4, checkA5, checkA6, checkA7];
    for (const check of checks) {
      const alert = check(project, state);
      if (alert) alerts.push(alert);
    }
  }

  // A8: 編集者の過負荷チェック
  const a8Alerts = await checkA8(projects);
  alerts.push(...a8Alerts);

  return alerts;
}
