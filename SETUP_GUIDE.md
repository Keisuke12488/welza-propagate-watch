# PC着手手順書

> DESIGN.md と併せて使う。これは「PCに座ってから動かすまで」のステップバイステップ。

所要時間目安：**3〜4時間**（コード生成1〜1.5h、外部サービス設定1.5h、デバッグ1h）

---

## STEP 0：着手前の準備（5分）

着手前にこれらが手元にある状態にする：

- [ ] PC（Mac/Windows/Linux）
- [ ] Node.js 20以上インストール済み
- [ ] Git インストール済み
- [ ] GitHubアカウントログイン済み
- [ ] Googleアカウント（プロパゲートスプシにアクセスできるもの）
- [ ] Slackの自分のワークスペース管理者権限
- [ ] Anthropic API key（既存のWelzaで使ってるもの）
- [ ] エディタ（VSCode 推奨。Claude Code 拡張入れておく）

---

## STEP 1：GitHubリポジトリ作成（5分）

1. github.com → 右上「+」→ New repository
2. 設定：
   - Repository name: `welza-propagate-watch`
   - Visibility: **Private**
   - Initialize with README: ✓
3. Create repository
4. ローカルにクローン：
   ```bash
   cd ~/projects   # 任意の作業ディレクトリ
   git clone https://github.com/<あなたのユーザー名>/welza-propagate-watch.git
   cd welza-propagate-watch
   ```

---

## STEP 2：Claude Codeで実装（1〜1.5時間）

ターミナルで `claude` を起動（Claude Code CLIがインストールされている前提）。

Claude Code に渡すプロンプト：

```
DESIGN.md の仕様に従って welza-propagate-watch を実装してください。

セクション9のコード詳細をそのまま実装し、各ファイルを作成してください。
セクション4のディレクトリ構造に従ってください。
セクション5のSupabaseスキーマは supabase/migrations/0001_initial.sql に集約してください。

実装後、以下を実行してください：
1. npm install で依存関係を入れる
2. npx tsc --noEmit で型チェック
3. npm run build でビルドが通るか確認
4. すべてのファイルを git add → commit → push

不明点があれば実装前に質問してください。
```

**注意**：DESIGN.md を Claude Code が読める場所に置いておく。リポジトリ直下に置いて `claude` を起動するのが一番簡単。

進行中、ときどき確認する：
- ファイル構造が DESIGN.md セクション4の通りか
- `package.json` の依存ライブラリが揃っているか
- ビルドエラーがないか

ビルドが通ったらSTEP 3へ。

---

## STEP 3：Supabaseセットアップ（15分）

### 3.1 プロジェクト作成

1. https://supabase.com にログイン
2. New Project
3. 設定：
   - Name: `welza-propagate-watch`
   - Region: Northeast Asia (Tokyo)
   - Database Password: 強いものを生成して保存
4. Create

### 3.2 マイグレーション実行

1. Supabaseダッシュボード → SQL Editor → New query
2. `supabase/migrations/0001_initial.sql` の中身を全部貼り付け
3. Run

エラーが出ないことを確認。Tablesセクションで4テーブルが作成されたことを確認：
- snapshots
- project_states
- alerts
- attendance

### 3.3 認証情報を取得

1. Settings → API
2. 以下をメモ：
   - `Project URL` → `SUPABASE_URL`
   - `service_role` の secret key → `SUPABASE_SERVICE_ROLE_KEY`

⚠️ service_role keyは絶対に公開しない（GitHubに上げない）。

---

## STEP 4：Google Cloud セットアップ（15分）

### 4.1 プロジェクト作成 & API有効化

1. https://console.cloud.google.com
2. プロジェクト作成（または既存利用）：`welza`
3. 左メニュー → APIs & Services → Library
4. 「Google Sheets API」検索 → 有効化

### 4.2 サービスアカウント作成

1. APIs & Services → Credentials
2. Create Credentials → Service Account
3. 設定：
   - Name: `propagate-watch`
   - Role: なし（不要）
4. 作成後、サービスアカウントの詳細を開く → KEYS タブ → Add Key → JSON
5. JSONファイルがダウンロードされる

### 4.3 JSONをBase64エンコード

ターミナルで実行：

```bash
# Mac/Linux
base64 -i ~/Downloads/welza-xxxxx.json | tr -d '\n' > /tmp/sa.b64
cat /tmp/sa.b64
# 出力された長い文字列をコピー → GOOGLE_SERVICE_ACCOUNT_KEY に使う

# Windows (PowerShell)
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\Users\<you>\Downloads\welza-xxxxx.json"))
```

### 4.4 プロパゲートスプシに権限付与

1. サービスアカウントのemail（`xxx@xxx.iam.gserviceaccount.com`形式）をコピー
2. **社長松岡さんに依頼**：「このメールアドレスを動画制作管理シートの閲覧者として追加してください」
3. もしくはKuwajima自身がスプシ管理者なら自分で追加：スプシを開く → 共有 → サービスアカウントemail入力 → 閲覧者で追加

### 4.5 スプシID取得

スプシのURL `https://docs.google.com/spreadsheets/d/【ここがID】/edit` から ID をコピー。

---

## STEP 5：Slack App セットアップ（15分）

### 5.1 App作成

1. https://api.slack.com/apps
2. Create New App → From scratch
3. 設定：
   - App Name: `Welza Propagate Watch`
   - Workspace: **自分の個人ワークスペース**（プロパゲート社のワークスペースではない）

### 5.2 Bot Token Scopes

1. 左メニュー → OAuth & Permissions
2. Scopes → Bot Token Scopes → Add an OAuth Scope
3. 以下を追加：
   - `chat:write`
   - `im:write`
   - `users:read`

### 5.3 Workspaceにインストール

1. ページ上部の `Install to Workspace`
2. Allow
3. 表示される **Bot User OAuth Token**（`xoxb-` で始まる）をコピー → `SLACK_BOT_TOKEN`

### 5.4 Signing Secret 取得

1. 左メニュー → Basic Information
2. App Credentials → Signing Secret → Show → コピー → `SLACK_SIGNING_SECRET`

### 5.5 自分のSlack User ID取得

1. Slackアプリで自分のプロフィールを開く
2. その他 → メンバーIDをコピー
3. `U` で始まる文字列 → `SLACK_TARGET_USER_ID`

### 5.6 Interactivity（後で設定、デプロイ後）

Vercelデプロイ後にURLが決まってから戻ってくる。今は飛ばす。

---

## STEP 6：環境変数を準備（5分）

リポジトリ直下に `.env.local` を作成：

```
GOOGLE_SERVICE_ACCOUNT_KEY=<STEP 4.3で取得したBase64文字列>
PROPAGATE_SHEET_ID=<STEP 4.5で取得したスプシID>
ATTENDANCE_FILE_PATH=
SLACK_BOT_TOKEN=xoxb-<STEP 5.3で取得>
SLACK_TARGET_USER_ID=U<STEP 5.5で取得>
SLACK_SIGNING_SECRET=<STEP 5.4で取得>
SUPABASE_URL=<STEP 3.3で取得>
SUPABASE_SERVICE_ROLE_KEY=<STEP 3.3で取得>
ANTHROPIC_API_KEY=sk-ant-<既存のもの>
TARGET_CLIENTS=<対象クライアント名カンマ区切り、空でも可>
CRON_SECRET=<openssl rand -hex 32 で生成>
```

`CRON_SECRET` 生成：

```bash
openssl rand -hex 32
```

⚠️ `.env.local` は `.gitignore` に入っていることを確認。GitHubに絶対上げない。

---

## STEP 7：ローカル動作確認（30分）

### 7.1 開発サーバー起動

```bash
npm run dev
```

### 7.2 snapshot ジョブを手動実行

別ターミナルで：

```bash
curl -X GET http://localhost:3000/api/cron/snapshot \
  -H "Authorization: Bearer <CRON_SECRETの値>"
```

期待する動作：
- 200 OK が返る
- レスポンスに `{ snapshotted: N, alerted: M }` が含まれる
- Supabase の `snapshots` テーブルにレコードが追加されている
- `project_states` テーブルに案件データが入っている

エラーが出る場合、ログを見て修正。よくある原因：
- スプシのヘッダー名が `src/lib/sheets.ts` の想定と違う → `rowsToProjects` 内のヘッダーマッピングを実シートに合わせる
- サービスアカウントがスプシにアクセス権を持っていない → STEP 4.4 を再確認
- 環境変数が読まれていない → `.env.local` の保存場所と内容確認

### 7.3 Slack DM 動作確認

スプシの中で、テスト用に「レビュー中」のまま48時間以上経過している案件があれば、自動で自分のSlackにDMが届くはず。

届かない場合：
- `SLACK_BOT_TOKEN`、`SLACK_TARGET_USER_ID`が正しいか
- Slack appがワークスペースにインストール済みか
- Botと自分でDM開いたことがあるか（最初の1回手動でやらないとAPI送信できない場合あり）

---

## STEP 8：Vercel デプロイ（15分）

### 8.1 Vercelに接続

1. https://vercel.com にログイン
2. Add New → Project
3. GitHubリポジトリ `welza-propagate-watch` を選択 → Import

### 8.2 環境変数設定

Settings → Environment Variables で `.env.local` の全変数を一つずつ追加。

⚠️ 値をコピペする時、改行や空白が混ざらないよう注意。

### 8.3 デプロイ

Deploy ボタン。1〜2分でビルド完了。

URLが発行される（例：`https://welza-propagate-watch.vercel.app`）。

### 8.4 Cron動作確認

Vercel ダッシュボード → Crons タブ。
- `*/5 * * * *` が `/api/cron/snapshot` に紐付いている
- `0 23 * * *` が `/api/cron/daily-summary` に紐付いている

5分待って、Functions ログで snapshot が動いているか確認。

---

## STEP 9：Slack Interactivity 設定（5分）

STEP 5の続き。Vercel URLが決まったので戻ってくる。

1. https://api.slack.com/apps → Welza Propagate Watch
2. 左メニュー → Interactivity & Shortcuts
3. Interactivity をON
4. Request URL: `https://<vercelのURL>/api/slack/interactions`
5. Save Changes

これでSlackボタン（[対応した][無視][後で]）が機能する。

---

## STEP 10：運用開始と1週間チューニング

### 初日

- 朝8時にdaily-summaryが届くか確認
- 即時アラートが届くか確認
- 誤検知が出ていないか目視確認

### 数日〜1週間

- アラートが多すぎる/少なすぎる場合、`src/rules/time-based.ts` `src/rules/completeness.ts` の閾値を調整
- 想定外のパターンを除外条件に追加：`src/rules/exceptions.ts`
- スプシのヘッダー名にズレがあれば `src/lib/sheets.ts` の `rowsToProjects` を修正

### 1週間後

ふりかえり：
- 何件の真陽性アラートが届いたか
- 何件が誤検知だったか
- アラートで実際に行動が変わったか
- 不要なルール / 足りないルール

これを基に Phase 2 の設計を考える。

---

## トラブルシューティング

### ビルドが通らない

```bash
rm -rf node_modules .next
npm install
npm run build
```

### Vercel Cronが動かない

- vercel.json が正しいか
- Hobbyプランのcron制限を確認（無料は1日数回まで）
- Pro プランなら5分間隔OK

### Slack DM が届かない

- Botと一度DMを開いてから再試行
- Bot Token Scopes に `im:write` があるか
- `SLACK_TARGET_USER_ID` が `U` で始まっているか

### スプシのデータが取れない

- サービスアカウントemailがスプシに閲覧者として追加されているか
- `PROPAGATE_SHEET_ID` がURLから正しく抽出されているか
- ヘッダー名が `rowsToProjects` の想定と一致しているか（実シートに合わせて調整）

### Supabaseで型エラー

- マイグレーションSQLが全部実行されたか
- service_role keyが正しいか（anon keyではない）

---

## チェックリスト（着手前にprintしてもいい）

```
事前準備
[ ] Node.js 20+
[ ] Git
[ ] GitHub アカウント
[ ] Googleアカウント（スプシアクセス可）
[ ] Slack 個人ワークスペース管理者権限
[ ] Anthropic API key

STEP 1: GitHub
[ ] welza-propagate-watch リポジトリ作成（Private）
[ ] ローカルにクローン

STEP 2: 実装
[ ] DESIGN.md を Claude Code に渡す
[ ] コード生成完了
[ ] ビルド通る

STEP 3: Supabase
[ ] プロジェクト作成
[ ] マイグレーション実行（4テーブル作成確認）
[ ] URL & service_role key 取得

STEP 4: Google Cloud
[ ] プロジェクト作成
[ ] Sheets API 有効化
[ ] サービスアカウント作成
[ ] JSONダウンロード → Base64
[ ] スプシに閲覧者追加

STEP 5: Slack App
[ ] App作成（個人ワークスペース）
[ ] Bot Token Scopes 設定
[ ] インストール
[ ] Bot Token & Signing Secret 取得
[ ] 自分のUser ID取得

STEP 6: 環境変数
[ ] .env.local 作成
[ ] CRON_SECRET 生成
[ ] .gitignore で除外確認

STEP 7: ローカル動作確認
[ ] npm run dev
[ ] snapshot手動実行
[ ] Supabaseにデータ入る
[ ] Slack DM 届く

STEP 8: Vercelデプロイ
[ ] リポジトリ接続
[ ] 環境変数全部設定
[ ] デプロイ成功
[ ] Cron登録確認

STEP 9: Slack Interactivity
[ ] Vercel URLでInteractivity URL設定

STEP 10: 運用
[ ] 初日 daily-summary 受信確認
[ ] 1週間 誤検知チューニング
```

---

## 参考：時間配分の目安

| ステップ | 時間 | 累計 |
|---|---|---|
| STEP 0 準備 | 5分 | 5分 |
| STEP 1 GitHub | 5分 | 10分 |
| STEP 2 実装 | 1〜1.5時間 | 1.5〜2時間 |
| STEP 3 Supabase | 15分 | 1.75〜2.25時間 |
| STEP 4 Google Cloud | 15分 | 2〜2.5時間 |
| STEP 5 Slack App | 15分 | 2.25〜2.75時間 |
| STEP 6 環境変数 | 5分 | 2.3〜2.8時間 |
| STEP 7 ローカル確認 | 30分 | 2.8〜3.3時間 |
| STEP 8 Vercel | 15分 | 3〜3.5時間 |
| STEP 9 Slack Interactivity | 5分 | 3.1〜3.6時間 |
| **合計** | | **3〜4時間** |

集中して座れる3〜4時間ブロックを確保してから着手するのが推奨。
