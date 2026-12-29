import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

/**
 * ローカルの SQLite（`node:sqlite`）を開き、表を用意する（`docs/plans/archive/sqlite-storage.md`）。
 *
 * - ファイルは既定で `data/esl-writing.db`（`ESL_DB_PATH`）。**Dropbox のフォルダには置かない**（同期中に書くと壊れることがある）
 * - WAL モード。サーバ 1 つから使う前提（自分専用・ローカル）
 * - 表の形は `SCHEMA_VERSION` で持ち、上げるときは `migrate()` に足す
 */

export const SCHEMA_VERSION = 9

const SCHEMA_V1 = `
CREATE TABLE paragraphs (
  id TEXT PRIMARY KEY,
  created_on TEXT NOT NULL,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE TABLE stages (
  paragraph_id TEXT NOT NULL REFERENCES paragraphs(id),
  stage TEXT NOT NULL,
  text TEXT NOT NULL,
  version INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (paragraph_id, stage)
);
CREATE TABLE feedbacks (
  paragraph_id TEXT PRIMARY KEY REFERENCES paragraphs(id),
  json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE ai_results (
  paragraph_id TEXT NOT NULL REFERENCES paragraphs(id),
  kind TEXT NOT NULL,
  json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (paragraph_id, kind)
);
CREATE TABLE meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`

/** 版 2（2026-11-11）: AI案への質問と答え（`docs/plans/archive/ai-followup-questions.md`）。 */
const SCHEMA_V2 = `
CREATE TABLE ai_questions (
  paragraph_id TEXT NOT NULL REFERENCES paragraphs(id),
  kind TEXT NOT NULL,
  seq INTEGER NOT NULL,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (paragraph_id, kind, seq)
);
`

/** 版 3（2026-11-11）: STEP 3 の「AI に質問」のやりとり（`docs/plans/archive/draft-chat.md`）。 */
const SCHEMA_V3 = `
CREATE TABLE draft_questions (
  paragraph_id TEXT NOT NULL REFERENCES paragraphs(id),
  seq INTEGER NOT NULL,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (paragraph_id, seq)
);
`

/** 版 4（2026-11-11）: 下書きの日本語訳の最新の 1 回分（`docs/plans/archive/draft-translation.md`）。 */
const SCHEMA_V4 = `
CREATE TABLE translations (
  paragraph_id TEXT PRIMARY KEY REFERENCES paragraphs(id),
  json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`

/** 版 5（2026-12-06）: 穴埋めの練習のお題と答え（`docs/plans/archive/parts-practice.md`）。版 6 からは使わず、記録だけ残す。 */
const SCHEMA_V5 = `
CREATE TABLE practice_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  answer TEXT,
  review_json TEXT,
  answered_at TEXT
);
`

/** 版 6（2026-12-07）: 問いに短く書く練習（`docs/plans/archive/free-writing-practice.md`）。版 7 からは使わず、表だけ残す。 */
const SCHEMA_V6 = `
CREATE TABLE writing_prompts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  text TEXT,
  feedback_json TEXT,
  written_at TEXT,
  skipped_at TEXT
);
`

/** 版 7（2026-12-07）: topic sentence にサポートを書く練習のお題と、やりとり（`docs/plans/archive/support-practice.md`）。 */
const SCHEMA_V7 = `
CREATE TABLE practice_topics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  text TEXT,
  turns_json TEXT,
  written_at TEXT,
  skipped_at TEXT
);
`

/** 版 8（2026-12-08）: どの練習で書いたか（NULL = パラグラフ全体。`docs/plans/archive/practice-parts.md`）。 */
const SCHEMA_V8 = `
ALTER TABLE practice_topics ADD COLUMN mode TEXT;
`

/** 版 9（2026-12-29）: エッセイの街の家。`records_json` は足すだけの記録（`docs/plans/archive/essay-town.md`）。 */
const SCHEMA_V9 = `
CREATE TABLE houses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_json TEXT NOT NULL,
  source TEXT NOT NULL,
  created_at TEXT NOT NULL,
  pending_json TEXT,
  records_json TEXT NOT NULL DEFAULT '[]',
  written_at TEXT,
  finished_at TEXT,
  skipped_at TEXT
);
`

/** `BEGIN IMMEDIATE` 〜 `COMMIT`。投げたら `ROLLBACK`。 */
export function transaction<T>(db: DatabaseSync, run: () => T): T {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = run()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function readMeta(db: DatabaseSync, key: string): string | null {
  const row = db.prepare('SELECT value FROM meta WHERE key = ?').get(key)
  return typeof row?.['value'] === 'string' ? row['value'] : null
}

export function writeMeta(db: DatabaseSync, key: string, value: string): void {
  db.prepare(
    'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  ).run(key, value)
}

function migrate(db: DatabaseSync): void {
  const hasMeta =
    db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'meta'").get() !==
    undefined
  const version = hasMeta ? Number(readMeta(db, 'schema_version') ?? 0) : 0
  if (version > SCHEMA_VERSION) {
    throw new Error(
      `DB の版（${version}）がこのアプリ（${SCHEMA_VERSION}）より新しいので開けません`,
    )
  }
  if (version === SCHEMA_VERSION) return
  transaction(db, () => {
    if (version < 1) db.exec(SCHEMA_V1)
    if (version < 2) db.exec(SCHEMA_V2)
    if (version < 3) db.exec(SCHEMA_V3)
    if (version < 4) db.exec(SCHEMA_V4)
    if (version < 5) db.exec(SCHEMA_V5)
    if (version < 6) db.exec(SCHEMA_V6)
    if (version < 7) db.exec(SCHEMA_V7)
    if (version < 8) db.exec(SCHEMA_V8)
    if (version < 9) db.exec(SCHEMA_V9)
    writeMeta(db, 'schema_version', String(SCHEMA_VERSION))
  })
}

/** 開いて表を用意する。`:memory:` も渡せる（テスト）。親のフォルダが無ければ作る。 */
export function openDatabase(file: string): DatabaseSync {
  if (file !== ':memory:') mkdirSync(path.dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  if (file !== ':memory:') db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA foreign_keys = ON')
  db.exec('PRAGMA busy_timeout = 5000')
  migrate(db)
  return db
}
