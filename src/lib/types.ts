// 台本ステータス（O列）
export type ScriptStatus =
  | "依頼中"
  | "下書き"
  | "レビュー中"
  | "修正中"
  | "確定"
  | "承認済み"
  | "却下";

// 編集ステータス（AA列）
export type EditStatus =
  | "⏳ 未着手"
  | "✏️ 編集者作業中"
  | "👁 CD確認中"
  | "🔧 編集者修正中"
  | "✅ 完了";

// 出勤状態
export type AttendanceStatus = "office" | "remote" | "half" | "off";

// ボール保持者の立場
export type BallHolderRole =
  | "担当CD"
  | "レビュー担当"
  | "承認者"
  | "担当編集者";

// ボール保持者情報
export interface BallHolder {
  role: BallHolderRole;
  name: string;
}

// スプシから読み取った案件1行分
export interface ProjectRow {
  dbId: string;
  managementNumber: string;
  client: string;
  title: string;
  cd: string;
  editor: string;
  scriptStatus: ScriptStatus | string;
  editStatus: EditStatus | string;
  shootingDate: string;
  shootingModel: string;
  materialUrl: string;
  spreadsheetUrl: string;
  raw: Record<string, string>;
}

// DB上の案件状態
export interface ProjectState {
  db_id: string;
  client: string;
  cd: string;
  editor: string;
  script_status: string;
  edit_status: string;
  raw: Record<string, string>;
  script_status_changed_at: string | null;
  edit_status_changed_at: string | null;
  updated_at: string;
}

// アラート定義
export interface AlertRule {
  id: string;
  category: "time-based" | "completeness";
  description: string;
}

// 検知されたアラート
export interface DetectedAlert {
  dbId: string;
  ruleId: string;
  ruleCategory: string;
  payload: AlertPayload;
}

// アラートペイロード
export interface AlertPayload {
  client: string;
  title: string;
  cd: string;
  editor: string;
  scriptStatus: string;
  editStatus: string;
  ballHolder: BallHolder;
  description: string;
  elapsedHours?: number;
  thresholdHours?: number;
  spreadsheetUrl: string;
  attendanceInfo?: string;
}

// DB上のアラートレコード
export interface AlertRecord {
  id: number;
  db_id: string;
  rule_id: string;
  rule_category: string;
  detected_at: string;
  payload: AlertPayload;
  delivered_at: string | null;
  user_response: string | null;
  user_response_at: string | null;
}

// 出勤レコード
export interface AttendanceRecord {
  member_name: string;
  date: string;
  status: AttendanceStatus;
  note: string | null;
}

// Slack interactive buttonのペイロード
export interface SlackInteractionPayload {
  type: string;
  actions: Array<{
    action_id: string;
    value: string;
  }>;
  user: {
    id: string;
  };
  message: {
    ts: string;
  };
  channel: {
    id: string;
  };
}
