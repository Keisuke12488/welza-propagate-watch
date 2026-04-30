import { google } from "googleapis";
import type { ProjectRow } from "./types";

// サービスアカウントキーをBase64デコードして認証
function getAuth() {
  const keyBase64 = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
  if (!keyBase64) {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_KEY を設定してください");
  }
  const keyJson = JSON.parse(Buffer.from(keyBase64, "base64").toString("utf-8"));
  return new google.auth.GoogleAuth({
    credentials: keyJson,
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
  });
}

// スプシのヘッダー名→ProjectRowフィールドのマッピング
// 実シートのヘッダーに合わせて調整する
const HEADER_MAP: Record<string, keyof ProjectRow> = {
  "db_id": "dbId",
  "DB_ID": "dbId",
  "管理番号": "managementNumber",
  "No": "managementNumber",
  "No.": "managementNumber",
  "クライアント": "client",
  "クライアント名": "client",
  "案件名": "title",
  "タイトル": "title",
  "企画名": "title",
  "CD": "cd",
  "担当CD": "cd",
  "編集者": "editor",
  "担当編集者": "editor",
  "台本ステータス": "scriptStatus",
  "編集ステータス": "editStatus",
  "撮影日": "shootingDate",
  "撮影モデル": "shootingModel",
  "素材URL": "materialUrl",
  "素材リンク": "materialUrl",
};

// ヘッダー行からマッピングを構築
function buildHeaderIndex(headers: string[]): Map<string, number> {
  const index = new Map<string, number>();
  headers.forEach((header, i) => {
    const trimmed = header.trim();
    if (trimmed) {
      index.set(trimmed, i);
    }
  });
  return index;
}

// 1行分のデータをProjectRowに変換
function rowToProject(
  row: string[],
  headerIndex: Map<string, number>,
  headers: string[],
  sheetId: string
): ProjectRow | null {
  // rawデータを構築（全列をヘッダー名で保持）
  const raw: Record<string, string> = {};
  headers.forEach((header, i) => {
    const trimmed = header.trim();
    if (trimmed && row[i] !== undefined) {
      raw[trimmed] = row[i];
    }
  });

  // db_idの取得を試みる（複数の候補から）
  let dbId = "";
  for (const key of ["db_id", "DB_ID"]) {
    const idx = headerIndex.get(key);
    if (idx !== undefined && row[idx]) {
      dbId = row[idx].trim();
      break;
    }
  }

  // db_idがなければスキップ
  if (!dbId) return null;

  // マッピングに基づいてフィールドを取得
  function getField(fieldName: keyof ProjectRow): string {
    for (const [headerName, mappedField] of Object.entries(HEADER_MAP)) {
      if (mappedField === fieldName) {
        const idx = headerIndex.get(headerName);
        if (idx !== undefined && row[idx]) {
          return row[idx].trim();
        }
      }
    }
    return "";
  }

  const spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${sheetId}`;

  return {
    dbId,
    managementNumber: getField("managementNumber"),
    client: getField("client"),
    title: getField("title"),
    cd: getField("cd"),
    editor: getField("editor"),
    scriptStatus: getField("scriptStatus"),
    editStatus: getField("editStatus"),
    shootingDate: getField("shootingDate"),
    shootingModel: getField("shootingModel"),
    materialUrl: getField("materialUrl"),
    spreadsheetUrl,
    raw,
  };
}

// 制作管理シートの全行を取得してProjectRow[]に変換
export async function fetchProjects(): Promise<ProjectRow[]> {
  const auth = getAuth();
  const sheets = google.sheets({ version: "v4", auth });
  const sheetId = process.env.PROPAGATE_SHEET_ID;

  if (!sheetId) {
    throw new Error("PROPAGATE_SHEET_ID を設定してください");
  }

  // シート名を自動検出（最初のシートを使用）
  const spreadsheet = await sheets.spreadsheets.get({
    spreadsheetId: sheetId,
  });
  const sheetName = spreadsheet.data.sheets?.[0]?.properties?.title ?? "Sheet1";

  const response = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId,
    range: `${sheetName}`,
  });

  const values = response.data.values;
  if (!values || values.length < 2) {
    return [];
  }

  const headers = values[0] as string[];
  const headerIndex = buildHeaderIndex(headers);
  const dataRows = values.slice(1) as string[][];

  // TARGET_CLIENTSでフィルタリング
  const targetClients = process.env.TARGET_CLIENTS
    ? process.env.TARGET_CLIENTS.split(",").map((c) => c.trim())
    : null;

  const projects: ProjectRow[] = [];
  for (const row of dataRows) {
    const project = rowToProject(row, headerIndex, headers, sheetId);
    if (!project) continue;

    // クライアントフィルタ
    if (targetClients && !targetClients.includes(project.client)) {
      continue;
    }

    projects.push(project);
  }

  return projects;
}

// スプシの生データ（JSONB保存用）を取得
export async function fetchRawRows(): Promise<{
  rows: Record<string, string>[];
  rowCount: number;
}> {
  const projects = await fetchProjects();
  return {
    rows: projects.map((p) => p.raw),
    rowCount: projects.length,
  };
}
