import type { DatabaseSync } from 'node:sqlite'
import { log } from '../log.js'
import {
  isPracticeMode,
  type PracticeEntry,
  type PracticeMode,
  type PracticeTopic,
  type PracticeTurn,
  parsePracticeTopic,
  parsePracticeTurns,
  RECENT_TOPICS,
} from '../shared/practice.js'
import { transaction } from './database.js'

/**
 * 練習のお題と書いたものの読み書き（表 `practice_topics`。`docs/plans/archive/support-practice.md`）。どのパラグラフにも属さない。
 *
 * - `text` は返事がまだ付いていない文。返事が付いたら `turns_json` に移して NULL にする
 * - 飛ばしたお題は印（`skipped_at`）を付けて残す（似たお題をまた作らないよう、最近のお題として AI に渡すため）
 */
export interface PracticeStore {
  /** お題と書いたもの（新しい順。飛ばしたものは除く）。読めない行は飛ばす。 */
  listPractice(): PracticeEntry[]
  /** 無ければ（飛ばしたものも）null。 */
  readPractice(id: number): PracticeEntry | null
  /** 最近の topic sentence（新しい順。飛ばしたものも含む）。`pairs` なら 2 つのパラグラフのお題だけ、でなければそれ以外。 */
  recentPracticeTopics(pairs: boolean): string[]
  addPractice(topics: readonly PracticeTopic[]): void
  /** 返事をもらう前に、書いた文と、どの練習で書いたかを残す。 */
  savePracticeText(id: number, text: string, mode?: PracticeMode): void
  /** やりとりを書き、返事待ちの文を空ける。返事をもらった文（最後の `text`）が今の返事待ちの文と違えば書かずに false。 */
  savePracticeTurns(id: number, turns: readonly PracticeTurn[]): boolean
  /** まだ書いていないお題を飛ばす。飛ばしたら true（無い・もう書いたなら false）。 */
  skipPractice(id: number): boolean
}

export function createPracticeStore(db: DatabaseSync, now: () => string): PracticeStore {
  const selectAll = db.prepare(
    'SELECT * FROM practice_topics WHERE skipped_at IS NULL ORDER BY id DESC',
  )
  const selectOne = db.prepare('SELECT * FROM practice_topics WHERE id = ? AND skipped_at IS NULL')
  const selectRecent = db.prepare('SELECT json FROM practice_topics ORDER BY id DESC')
  const insert = db.prepare('INSERT INTO practice_topics (json, created_at) VALUES (?, ?)')
  const updateText = db.prepare(
    'UPDATE practice_topics SET text = ?, written_at = ?, mode = ? WHERE id = ?',
  )
  const updateTurns = db.prepare(
    'UPDATE practice_topics SET turns_json = ?, text = NULL WHERE id = ? AND text = ?',
  )
  const updateSkipped = db.prepare(
    'UPDATE practice_topics SET skipped_at = ? WHERE id = ? AND written_at IS NULL AND skipped_at IS NULL',
  )

  function toEntry(row: Record<string, unknown>): PracticeEntry | null {
    const id = Number(row['id'])
    const { text, written_at: writtenAt, turns_json: json } = row
    const topic = parsePracticeTopic(String(row['json']))
    const turns = typeof json === 'string' ? parsePracticeTurns(json) : []
    if (topic === null || turns === null) {
      log.warn(`練習のお題 ${id} を読めません（形が違います）`)
      return null
    }
    return {
      id,
      ...topic,
      createdAt: String(row['created_at']),
      text: typeof text === 'string' ? text : null,
      turns,
      mode: isPracticeMode(row['mode']) ? row['mode'] : 'whole',
      writtenAt: typeof writtenAt === 'string' ? writtenAt : null,
    }
  }

  return {
    listPractice() {
      return selectAll.all().flatMap((row) => toEntry(row) ?? [])
    },
    readPractice(id) {
      const row = selectOne.get(id)
      return row === undefined ? null : toEntry(row)
    },
    recentPracticeTopics(pairs) {
      return selectRecent
        .all()
        .flatMap((row) => parsePracticeTopic(String(row['json'])) ?? [])
        .filter((topic) => (topic.pair !== null) === pairs)
        .slice(0, RECENT_TOPICS)
        .map((topic) => topic.topic)
    },
    addPractice(topics) {
      const createdAt = now()
      transaction(db, () => {
        for (const { topic, ja, task, given, pair } of topics) {
          insert.run(JSON.stringify({ topic, ja, task, given, pair }), createdAt)
        }
      })
    },
    savePracticeText(id, text, mode = 'whole') {
      updateText.run(text, now(), mode, id)
    },
    savePracticeTurns(id, turns) {
      const text = turns.at(-1)?.text ?? ''
      return Number(updateTurns.run(JSON.stringify(turns), id, text).changes) > 0
    },
    skipPractice(id) {
      return Number(updateSkipped.run(now(), id).changes) > 0
    },
  }
}
