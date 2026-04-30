import * as XLSX from "xlsx";
import * as fs from "fs";
import { supabase } from "./supabase";
import type { AttendanceRecord, AttendanceStatus } from "./types";

// 出勤状態の文字列→ステータスマッピング
function parseStatus(value: string): AttendanceStatus {
  const v = value.trim();
  if (v === "出社" || v === "出勤") return "office";
  if (v === "リモート" || v === "在宅" || v === "テレワーク") return "remote";
  if (v === "半休" || v === "午前休" || v === "午後休") return "half";
  if (v === "休み" || v === "休日" || v === "有給" || v === "公休" || v === "欠勤") return "off";
  // デフォルトは出勤扱い
  return "office";
}

// xlsxファイルを読み込んでパース
export async function parseAttendanceFile(filePath: string): Promise<AttendanceRecord[]> {
  const buffer = fs.readFileSync(filePath);
  const workbook = XLSX.read(buffer, { type: "buffer" });

  const records: AttendanceRecord[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<Record<string, string>>(sheet, {
      raw: false,
    });

    for (const row of rows) {
      // 「名前」列と「日付」列を探す
      const name = row["名前"] ?? row["氏名"] ?? row["担当者"] ?? "";
      const date = row["日付"] ?? row["出勤日"] ?? "";
      const status = row["ステータス"] ?? row["勤務形態"] ?? row["区分"] ?? "";

      if (!name || !date) continue;

      records.push({
        member_name: name.trim(),
        date,
        status: parseStatus(status),
        note: row["備考"] ?? null,
      });
    }
  }

  return records;
}

// 出勤データをSupabaseにupsert
export async function loadAttendance(filePath: string): Promise<number> {
  const records = await parseAttendanceFile(filePath);
  if (records.length === 0) return 0;

  const { error } = await supabase
    .from("attendance")
    .upsert(
      records.map((r) => ({
        member_name: r.member_name,
        date: r.date,
        status: r.status,
        note: r.note,
      })),
      { onConflict: "member_name,date" }
    );

  if (error) {
    throw new Error(`出勤データの保存に失敗: ${error.message}`);
  }

  return records.length;
}

// 特定メンバーの今日の出勤状態を取得
export async function getTodayAttendance(
  memberName: string
): Promise<AttendanceRecord | null> {
  const today = new Date().toISOString().split("T")[0];

  const { data, error } = await supabase
    .from("attendance")
    .select("*")
    .eq("member_name", memberName)
    .eq("date", today)
    .single();

  if (error || !data) return null;

  return {
    member_name: data.member_name,
    date: data.date,
    status: data.status as AttendanceStatus,
    note: data.note,
  };
}

// 特定メンバーの次回出勤日を取得
export async function getNextWorkday(
  memberName: string
): Promise<string | null> {
  const today = new Date().toISOString().split("T")[0];

  const { data, error } = await supabase
    .from("attendance")
    .select("date")
    .eq("member_name", memberName)
    .gt("date", today)
    .neq("status", "off")
    .order("date", { ascending: true })
    .limit(1)
    .single();

  if (error || !data) return null;
  return data.date;
}

// ボール保持者の出勤情報文字列を生成
export async function getAttendanceInfo(memberName: string): Promise<string> {
  const today = await getTodayAttendance(memberName);

  if (today) {
    if (today.status === "off") {
      const next = await getNextWorkday(memberName);
      return next ? `本日休み（次回出勤: ${next}）` : "本日休み（次回出勤不明）";
    }
    const statusLabel =
      today.status === "office" ? "出社" :
      today.status === "remote" ? "リモート" :
      today.status === "half" ? "半休" : "出勤";
    return `本日${statusLabel}`;
  }

  // 出勤データなし→出勤前提
  return "出勤情報なし（出勤前提）";
}
