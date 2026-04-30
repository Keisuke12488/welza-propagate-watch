import type { ProjectRow } from "../lib/types";

// 正当な空欄の除外ロジック
// 各関数はtrueを返した場合「このアラートは除外（正当）」を意味する

// 撮影日が未来なら素材URLの空欄は正当
export function isShootingInFuture(project: ProjectRow): boolean {
  if (!project.shootingDate) return false;
  const shootingDate = new Date(project.shootingDate);
  return shootingDate > new Date();
}

// 編集ステータスが未着手段階で編集関連が空欄なのは正当
export function isPreEditPhase(project: ProjectRow): boolean {
  return (
    !project.editStatus ||
    project.editStatus === "⏳ 未着手"
  );
}

// 台本ステータスがレビュー前段階で撮影日の空欄は正当
export function isPreReviewPhase(project: ProjectRow): boolean {
  const preReviewStatuses = ["依頼中", "下書き"];
  return preReviewStatuses.includes(project.scriptStatus);
}

// 承認済みから48時間以内なら撮影日空欄を除外
export function isWithin48Hours(changedAt: string | null): boolean {
  if (!changedAt) return false;
  const changed = new Date(changedAt);
  const now = new Date();
  const hours = (now.getTime() - changed.getTime()) / (1000 * 60 * 60);
  return hours < 48;
}

// 案件のステータスが終了状態かどうか
export function isTerminalStatus(project: ProjectRow): boolean {
  return (
    project.scriptStatus === "却下" ||
    project.editStatus === "✅ 完了"
  );
}
