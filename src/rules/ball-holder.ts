import type { BallHolder, ProjectRow, ScriptStatus, EditStatus } from "../lib/types";

// レビュー担当の固定メンバー
const REVIEWERS = "松岡・樫崎";

// 承認者の固定メンバー
const APPROVERS = "代表 or ディレクターリーダー";

// 台本ステータス（O列）からボール保持者を判定
function fromScriptStatus(
  status: ScriptStatus | string,
  cd: string
): BallHolder | null {
  switch (status) {
    case "依頼中":
    case "下書き":
    case "修正中":
      return { role: "担当CD", name: cd || "不明" };
    case "レビュー中":
      return { role: "レビュー担当", name: REVIEWERS };
    case "確定":
      return { role: "承認者", name: APPROVERS };
    default:
      return null;
  }
}

// 編集ステータス（AA列）からボール保持者を判定
function fromEditStatus(
  status: EditStatus | string,
  cd: string,
  editor: string
): BallHolder | null {
  switch (status) {
    case "⏳ 未着手":
    case "✏️ 編集者作業中":
    case "🔧 編集者修正中":
      return { role: "担当編集者", name: editor || "不明" };
    case "👁 CD確認中":
      return { role: "担当CD", name: cd || "不明" };
    default:
      return null;
  }
}

// 案件のボール保持者を判定
// 編集段階に入っていれば編集ステータスを優先、それ以外は台本ステータスで判定
export function determineBallHolder(project: ProjectRow): BallHolder {
  // 編集ステータスが設定されている場合はそちらを優先
  if (project.editStatus && project.editStatus !== "✅ 完了") {
    const holder = fromEditStatus(
      project.editStatus,
      project.cd,
      project.editor
    );
    if (holder) return holder;
  }

  // 台本ステータスで判定
  if (project.scriptStatus) {
    const holder = fromScriptStatus(project.scriptStatus, project.cd);
    if (holder) return holder;
  }

  // 判定不能
  return { role: "担当CD", name: project.cd || "不明" };
}
