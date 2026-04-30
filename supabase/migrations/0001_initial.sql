-- welza-propagate-watch 初期スキーマ
-- スプシの定期取得結果。差分検知の元データ。
CREATE TABLE snapshots (
  id BIGSERIAL PRIMARY KEY,
  taken_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sheet_id TEXT NOT NULL,
  rows JSONB NOT NULL,
  row_count INT NOT NULL
);
CREATE INDEX idx_snapshots_taken_at ON snapshots(taken_at DESC);

-- 案件ごとの最新状態。db_id主キー。
CREATE TABLE project_states (
  db_id TEXT PRIMARY KEY,
  client TEXT,
  cd TEXT,
  editor TEXT,
  script_status TEXT,
  edit_status TEXT,
  raw JSONB NOT NULL,
  script_status_changed_at TIMESTAMPTZ,
  edit_status_changed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 発火アラート履歴。重複通知防止と将来の学習素材。
CREATE TABLE alerts (
  id BIGSERIAL PRIMARY KEY,
  db_id TEXT NOT NULL,
  rule_id TEXT NOT NULL,
  rule_category TEXT NOT NULL,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  payload JSONB NOT NULL,
  delivered_at TIMESTAMPTZ,
  user_response TEXT,
  user_response_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_alerts_dedupe
  ON alerts(db_id, rule_id, (detected_at::date));

-- 出勤表からの構造化データ。
CREATE TABLE attendance (
  id BIGSERIAL PRIMARY KEY,
  member_name TEXT NOT NULL,
  date DATE NOT NULL,
  status TEXT NOT NULL,
  note TEXT,
  loaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX idx_attendance ON attendance(member_name, date);
