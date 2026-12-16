-- 問題本體。刻意不存 IP、User-Agent 或任何可識別提問者的欄位。
CREATE TABLE questions (
  id          TEXT PRIMARY KEY,                 -- 隨機 12 碼，不用流水號，避免被猜出總量
  body        TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 300),
  source      TEXT NOT NULL CHECK (source IN ('ig','igcf','x','direct','other')),
  source_raw  TEXT,                              -- 只有 source='other' 時保留原始參數（已清洗、≤32 字）
  status      TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','answered','archived')),
  answer      TEXT CHECK (answer IS NULL OR length(answer) <= 500),
  image_key   TEXT,                              -- R2 上最近一次存的限動圖 key
  created_at  TEXT NOT NULL,                     -- UTC ISO 8601；顯示時才轉台北時間
  updated_at  TEXT NOT NULL,
  archived_at TEXT
);
CREATE INDEX idx_questions_list ON questions (status, created_at DESC);
CREATE INDEX idx_questions_source ON questions (source, status, created_at DESC);

-- 頻率限制計數。key 是「每日輪替鹽 + IP」的 SHA-256，只用來擋洗版，一天後就失效並被清掉，
-- 而且和 questions 沒有任何關聯欄位。
CREATE TABLE rate_limits (
  bucket       TEXT NOT NULL,                   -- 'ask' 或 'login'
  key          TEXT NOT NULL,
  count        INTEGER NOT NULL,
  window_start INTEGER NOT NULL,                -- epoch 秒
  PRIMARY KEY (bucket, key)
);
