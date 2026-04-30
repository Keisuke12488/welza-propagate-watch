# welza-propagate-watch 全体設計書 v2

> Kuwajima個人の管理業務支援ツール
> プロパゲート社のスプレッドシートを定期監視し、停滞・空欄をKuwajima個人のSlackに通知する
> 最終更新: 2026-04-30（最新CDマニュアル v11対応）

---

## 1. プロジェクトの目的と原則

### 目的

プロパゲート社の動画制作管理シートを5分間隔で読み取り、停滞・空欄・過負荷を検知してKuwajima個人のSlack DMに通知する。Kuwajima（案件管理側）の認知負荷を減らす。

### 利用者

Kuwajima一人（案件管理側、CDではない）。先方や他者には通知を送らない。

### 4つの絶対原則

1. プロパゲート社のスプシは**読み取り専用**。書き込まない。
2. プロパゲート社のSlackには**一切触らない**。
3. 通知は**Kuwajima個人のSlack DM**にのみ送る。
4. 拡張前提で書く。後でContextRule層・自動返信機能・ナレッジベース連携を足せる構造にする。

---

## 2. 監視対象シート

最新の運用は**2シート体制**（2026-04-21統合以降）：

| シート | 監視対象 | 役割 |
|---|---|---|
| 制作管理シート | ✅ 読み取り | 台本作成〜納品まで全段階を1枚で管理 |
| 編集者ポータル | ❌ 監視外 | 制作管理シートからミラー、外部編集者用 |
| 出勤表（xlsx） | ✅ 読み取り | 担当者の出勤日確認、通知タイミング調整 |

**監視するのは制作管理シート1枚のみ**。編集者ポータルは制作管理シートからミラーされる従属データなので監視不要。

---

## 3. 案件のステータス2系統

最新運用では、案件のステージは2列で管理される。

### O列：台本ステータス（制作前段階）

| 値 | 意味 | ボール保持者 |
|---|---|---|
| 依頼中 | マーケ起票直後、CD未着手 | CD |
| 下書き | CD作業中 | CD |
| レビュー中 | レビュー中 | レビュー担当（松岡・樫崎） |
| 修正中 | 台本修正中 | CD |
| 確定 | 承認待ち | 承認者（代表 or ディレクターリーダー） |
| 承認済み | 最終承認済み | （次フェーズへ） |
| 却下 | 不採用 | （❌タブ自動移動） |

### AA列：編集ステータス（編集段階・編集者ポータルのミラー）

| 値 | 意味 | ボール保持者 |
|---|---|---|
| ⏳ 未着手 | 編集者にアサイン済み・未着手 | 編集者 |
| ✏️ 編集者作業中 | 編集中 | 編集者 |
| 👁 CD確認中 | 編集者から上がってきた、CDが確認中 | CD |
| 🔧 編集者修正中 | CDがNG出して編集者が修正中 | 編集者 |
| ✅ 完了 | 完了 | （納品済み） |

---

## 4. アーキテクチャ全体像

```
┌──────────────────────────────────────────┐
│ プロパゲート側（読み取りのみ・触らない）           │
│  ・制作管理シート（Google Sheets）             │
│  ・出勤表（xlsx）                             │
└──────────────────────────────────────────┘
                  ↑ 読み取り
                  │
┌──────────────────────────────────────────┐
│ welza-propagate-watch（Vercelデプロイ）       │
│                                              │
│  [入力層]                                    │
│  ├ Google Sheets API 5分ポーリング           │
│  └ 出勤表xlsxパーサ                          │
│                                              │
│  [統合層]                                    │
│  ├ db_id主キーで案件状態管理                 │
│  ├ 前回スナップショットとの差分検知           │
│  └ 状態変化タイムスタンプ記録                 │
│                                              │
│  [判断層]                                    │
│  ├ 系統A: 時間ベースルール                    │
│  ├ 系統B: 完成度ベースルール                  │
│  ├ ボール保持者判定                           │
│  └ 正当な空欄の除外ルール                    │
│                                              │
│  [配信層]                                    │
│  ├ 即時通知（5分間隔）                       │
│  ├ 朝8時 日次サマリー                        │
│  └ 重複通知防止                              │
│                                              │
│  [蓄積層 / Phase2拡張用]                     │
│  ├ 全イベントログJSONB保存                   │
│  ├ Slack interactive button応答記録          │
│  └ 後でContextRule素材として使える構造       │
└──────────────────────────────────────────┘
                  ↓ DM
┌──────────────────────────────────────────┐
│ Kuwajima個人Slackワークスペース              │
│  ・自分宛てDMでアラート受信                   │
│  ・本文に「ボール保持者」明示                 │
│  ・[対応した][無視][後で]ボタン              │
└──────────────────────────────────────────┘
```

---

## 5. 技術スタック

| 層 | 技術 |
|---|---|
| 言語 | TypeScript |
| ランタイム | Node.js 20+ |
| フレームワーク | Next.js 14+（Pages Router、Cron用） |
| ホスティング | Vercel |
| 定期実行 | Vercel Cron |
| DB | Supabase (PostgreSQL) |
| スプシ読み取り | googleapis (Google Sheets API v4) |
| xlsx読み取り | xlsx (SheetJS) |
| Slack送信 | @slack/web-api |
| AI（Phase 2用スタブ） | @anthropic-ai/sdk |

---

## 6. ディレクトリ構造

```
welza-propagate-watch/
├── src/
│   ├── lib/
│   │   ├── sheets.ts          # Google Sheets API
│   │   ├── slack.ts           # Slack DM送信
│   │   ├── supabase.ts        # DB接続
│   │   ├── attendance.ts      # 出勤表xlsxパース
│   │   ├── claude.ts          # Anthropic API（Phase2用スタブ）
│   │   └── types.ts           # 型定義
│   ├── rules/
│   │   ├── time-based.ts      # 系統A
│   │   ├── completeness.ts    # 系統B
│   │   ├── exceptions.ts      # 正当な空欄の除外条件
│   │   └── ball-holder.ts     # ボール保持者判定
│   ├── jobs/
│   │   ├── snapshot.ts        # 5分間隔スナップショット
│   │   ├── daily-summary.ts   # 朝8時サマリー
│   │   └── alert-dispatch.ts  # 即時通知
│   └── pages/
│       └── api/
│           ├── cron/
│           │   ├── snapshot.ts
│           │   └── daily-summary.ts
│           └── slack/
│               └── interactions.ts
├── supabase/
│   └── migrations/
│       └── 0001_initial.sql
├── .env.example
├── .gitignore
├── package.json
├── tsconfig.json
├── next.config.js
├── vercel.json
└── README.md
```

実装の詳細（ヘッダーマッピング、エラーハンドリング、内部関数の構造など）はClaude Codeに判断させる。設計書では構造と要件のみ規定する。

---

## 7. データベース設計（Supabase）

### snapshots テーブル

スプシの定期取得結果。差分検知の元データ。

```sql
CREATE TABLE snapshots (
  id BIGSERIAL PRIMARY KEY,
  taken_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sheet_id TEXT NOT NULL,
  rows JSONB NOT NULL,
  row_count INT NOT NULL
);
CREATE INDEX idx_snapshots_taken_at ON snapshots(taken_at DESC);
```

### project_states テーブル

案件ごとの最新状態。db_id主キー。

```sql
CREATE TABLE project_states (
  db_id TEXT PRIMARY KEY,
  client TEXT,
  cd TEXT,                          -- 担当CD名
  editor TEXT,                      -- 担当編集者名
  script_status TEXT,               -- O列: 台本ステータス
  edit_status TEXT,                 -- AA列: 編集ステータス
  raw JSONB NOT NULL,
  script_status_changed_at TIMESTAMPTZ,
  edit_status_changed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### alerts テーブル

発火アラート履歴。重複通知防止と将来の学習素材。

```sql
CREATE TABLE alerts (
  id BIGSERIAL PRIMARY KEY,
  db_id TEXT NOT NULL,
  rule_id TEXT NOT NULL,
  rule_category TEXT NOT NULL,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  payload JSONB NOT NULL,
  delivered_at TIMESTAMPTZ,
  user_response TEXT,               -- 'acted'/'ignored'/'later'
  user_response_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_alerts_dedupe
  ON alerts(db_id, rule_id, (detected_at::date));
```

### attendance テーブル

出勤表からの構造化データ。

```sql
CREATE TABLE attendance (
  id BIGSERIAL PRIMARY KEY,
  member_name TEXT NOT NULL,
  date DATE NOT NULL,
  status TEXT NOT NULL,             -- 'office'/'remote'/'half'/'off'
  note TEXT,
  loaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX idx_attendance ON attendance(member_name, date);
```

---

## 8. アラートルール仕様

### 系統A：時間ベース

| ID | ルール | 閾値 |
|---|---|---|
| A1 | O列=「レビュー中」のまま停滞 | 48時間 |
| A2 | O列=「修正中」のまま停滞 | 3日 |
| A3 | O列=「確定」のまま停滞（承認放置） | 48時間 |
| A4 | AA列=「✏️編集者作業中」のまま停滞 | 5日 |
| A5 | AA列=「👁CD確認中」のまま停滞 | 2日 |
| A6 | AA列=「🔧編集者修正中」のまま停滞 | 3日 |
| A7 | 撮影日確定後 編集者未アサイン | 24時間 |
| A8 | 編集者の同時担当案件超過 | 10本 |

### 系統B：完成度ベース

| ID | ルール | 除外条件 |
|---|---|---|
| B1 | O列=「承認済み」だが撮影日が空 | 48時間未経過なら除外 |
| B2 | 撮影日が過去なのに素材URL（T列）が空 | 撮影日が未来なら除外 |
| B3 | 撮影日確定なのに撮影モデルが空 | 撮影日未確定なら除外 |
| B4 | クライアント名空欄 | なし |

### 正当な空欄の除外ロジック

`src/rules/exceptions.ts` に集約。実装はClaude Codeが判断。原則：

- 撮影日が未来日付の素材URL空欄は無視
- 編集ステータスが未着手の段階で編集情報が空欄なのは無視
- script_statusがレビュー前段階の撮影日空欄は無視

---

## 9. ボール保持者判定

### 要件

各アラートの通知文面に**「ボール保持者」を必ず明示する**。これによってKuwajimaは一目で「誰のボールが止まってるか」を把握できる。

### 判定マッピング

| ステータス | 立場 | 実名取得元 |
|---|---|---|
| O列=依頼中・下書き・修正中 | 担当CD | スプシのCD列 |
| O列=レビュー中 | レビュー担当 | 固定文字列（松岡・樫崎） |
| O列=確定 | 承認者 | 固定文字列（代表 or ディレクターリーダー） |
| AA列=⏳未着手・✏️編集者作業中・🔧編集者修正中 | 担当編集者 | スプシの編集者列 |
| AA列=👁CD確認中 | 担当CD | スプシのCD列 |

### 出力形式

通知本文に以下を含める：
- 立場（例：「レビュー担当」「担当編集者」）
- 実名（例：「松岡ココ」「天野」）

実装の詳細はClaude Codeに判断させる。`src/rules/ball-holder.ts` に集約する。

---

## 10. 通知設計

### 配信タイミング

| タイミング | 内容 |
|---|---|
| 5分間隔（Cron） | snapshot取得 + 差分検知 + 即時通知 |
| 朝8時 JST（Cron） | その日のアクティブアラート集約サマリー |

### 重複通知防止

同じ`(db_id, rule_id)`は24時間に1回まで（alertsテーブルのUNIQUE INDEXで制御）。

### 通知文面テンプレート

```
[#28] アーリーバード「5分でこんなに」
ステータス: O列=レビュー中
ボール保持者: レビュー担当（松岡・樫崎）
担当CD: 松岡ココ
経過: 3日（閾値2日）
最終更新: 4/24 18:00
出勤予定: 本日(4/29)出勤あり
[スプシで開く](URL)

ボタン: [対応した] [無視] [後で]
```

### 出勤表連携

- 担当者の今日の出勤を確認
- 出勤日でなければ「次回出勤日 X月X日」と本文に追記
- 出勤データがなければ「出勤前提」で通知

---

## 11. 環境変数

`.env.example`：

```
# Google Sheets
GOOGLE_SERVICE_ACCOUNT_KEY=    # サービスアカウントJSONのBase64
PROPAGATE_SHEET_ID=            # スプシID（URLから取得）

# 出勤表
ATTENDANCE_FILE_PATH=          # ローカルパス or Drive ID

# Slack
SLACK_BOT_TOKEN=               # xoxb-で始まる Bot User OAuth Token
SLACK_TARGET_USER_ID=          # KuwajimaのSlack User ID
SLACK_SIGNING_SECRET=          # Interactive button検証用

# Supabase
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=

# Anthropic（Phase 2用、Phase 1では未使用）
ANTHROPIC_API_KEY=

# 絞り込み
TARGET_CLIENTS=                # カンマ区切り対象クライアント名

# Cron認証
CRON_SECRET=
```

---

## 12. Vercel Cron設定

`vercel.json`：

```json
{
  "crons": [
    { "path": "/api/cron/snapshot", "schedule": "*/5 * * * *" },
    { "path": "/api/cron/daily-summary", "schedule": "0 23 * * *" }
  ]
}
```

注: cron時刻はUTC、`0 23 * * *` = JST 朝8:00。

各Cronエンドポイントは `Bearer $CRON_SECRET` でガードする。

---

## 13. 実装順序

Claude Codeに渡す時の推奨順序：

1. プロジェクト初期化（package.json, tsconfig.json, next.config.js）
2. Supabaseマイグレーションファイル
3. lib/types.ts（型定義）
4. lib/supabase.ts（DB接続）
5. lib/sheets.ts（スプシ読み取り）
6. lib/slack.ts（DM送信）
7. lib/attendance.ts（xlsxパース）
8. lib/claude.ts（Anthropicスタブ）
9. rules/ball-holder.ts（ボール保持者判定）
10. rules/exceptions.ts（除外条件）
11. rules/time-based.ts（A1-A8）
12. rules/completeness.ts（B1-B4）
13. jobs/snapshot.ts
14. jobs/daily-summary.ts
15. pages/api/cron/snapshot.ts
16. pages/api/cron/daily-summary.ts
17. pages/api/slack/interactions.ts
18. vercel.json
19. README.md（セットアップ手順）

各ファイルの実装詳細はClaude Codeが判断する。設計書は要件と構造を規定する。

---

## 14. Phase 2 以降の拡張余地

Phase 1 では実装しないが、後から追加できる構造を最初から準備：

| 拡張項目 | 準備しておくこと |
|---|---|
| ContextRule層 | `alerts.payload` をJSONBで蓄積、後で構造化データ抽出可能 |
| AI判断 | `lib/claude.ts` をスタブで作っておく、import準備のみ |
| ナレッジベース連携 | 台本7原則・FB指示パターン等を後でWelzaに取り込めるよう、外部参照型のスキーマを後付け可能 |
| 自動返信 | Slack interactive button応答を `alerts.user_response` に蓄積 |
| マーケ起票検知 | 「依頼中→着手なし」ルール追加（Phase 1では除外） |

これらを後から追加する時、既存の Phase 1 コードを壊さずに上に積める設計を維持する。

---

## 15. スコープ外

Phase 1 では以下を実装しない：

- プロパゲート側Slackへの読み書き
- ContextRule層
- AI判断（ルールベースのみ）
- 動画解析
- 自動返信機能
- スプシへの書き込み
- マーケ起票検知（Kuwajimaが現状CD案件を持っていないため）
- ナレッジベース連携

---

## 16. 設計判断記録

| 判断 | 理由 |
|---|---|
| C方式（先方ノータッチ・GAS不要）採用 | 先方の城に介入したくない、潤下水の存在様式 |
| 5分ポーリング | リアルタイム性は不要、5分遅延で実用十分 |
| db_id主キー突合 | 整合性バグ防止、管理番号は連番で永続性なし |
| ルールベース判定 | Phase1ではAI判断不要、誤検知リスクを抑える |
| 個人Slackへの配信のみ | 社長松岡さんの「いらない」判断に従う、Kuwajima個人ツール化 |
| ボール保持者を本文明示 | 「誰のボールが止まってるか」を一目で把握、転送・連絡が即できる |
| 拡張前提のスキーマ | `user_response`、`payload` JSONBを最初から持つことでPhase 2移行スムーズ |
| 独立リポジトリ | Telopに影響しない、Claude Codeで回しやすい、48時間スコープに最適 |
| 監視は制作管理シートのみ | 編集者ポータルはミラーなので監視不要、2026-04-21統合以降の最新運用に対応 |
| 実装詳細はClaude Code判断 | 設計書は要件と構造のみ規定、実装の自由度を保つ |

---

## 17. Claude Code への指示

このDESIGN.mdをClaude Codeに渡す時、以下を明示する：

1. このドキュメントは**要件と構造**を規定する
2. 実装の細部（ヘッダーマッピング、エラーハンドリング、内部関数構造など）は**Claude Codeが判断する**
3. 不明点は実装前に質問する
4. 各ファイル完成ごとにcommit・push
5. ビルド（`npm run build`）が通ることを確認

実装中に発見したスプシの実構造（実際のヘッダー名・列位置）に応じて、`lib/sheets.ts` の rowsToProjects 関数を調整する。設計書のステータス値・列名は最新CDマニュアルに基づくが、実シートとズレがあれば実シートを優先する。
