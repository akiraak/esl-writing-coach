import type { DatabaseSync } from 'node:sqlite'
import { log } from '../log.js'
import {
  isPracticeKind,
  type PracticeKind,
  type PracticeQuestion,
  type PracticeReview,
  type PracticeText,
  parsePracticeReview,
  parsePracticeText,
} from '../shared/practice.js'

/**
 * パーツの練習のお題と答えの読み書き（表 `practice_questions`。`docs/plans/archive/parts-practice.md`）。
 * どのパラグラフにも属さない。答えは 1 つのお題につき最新の 1 回分だけ。
 */
export interface PracticeStore {
  /** 今までのお題（新しい順）。読めない行は飛ばす。 */
  listPractice(): PracticeQuestion[]
  /** 無ければ null。 */
  readPractice(id: number): PracticeQuestion | null
  addPractice(kind: PracticeKind, text: PracticeText): PracticeQuestion
  /** 答えを上書きする。 */
  savePracticeAnswer(id: number, answer: string): void
  /** AI に見てもらった結果を書く。見てもらった文（`review.answer`）が今の答えと違えば書かずに false。 */
  savePracticeReview(id: number, review: PracticeReview): boolean
  /** まだ書いていないお題を消す。消したら true（無い・もう書いたなら false）。 */
  deleteUnansweredPractice(id: number): boolean
}

export function createPracticeStore(db: DatabaseSync, now: () => string): PracticeStore {
  const selectAll = db.prepare('SELECT * FROM practice_questions ORDER BY id DESC')
  const selectOne = db.prepare('SELECT * FROM practice_questions WHERE id = ?')
  const insert = db.prepare(
    'INSERT INTO practice_questions (kind, json, created_at) VALUES (?, ?, ?)',
  )
  const updateAnswer = db.prepare(
    'UPDATE practice_questions SET answer = ?, answered_at = ? WHERE id = ?',
  )
  const updateReview = db.prepare(
    'UPDATE practice_questions SET review_json = ? WHERE id = ? AND answer = ?',
  )
  const deleteUnanswered = db.prepare(
    'DELETE FROM practice_questions WHERE id = ? AND answer IS NULL',
  )

  function toQuestion(row: Record<string, unknown>): PracticeQuestion | null {
    const id = Number(row['id'])
    const kind = row['kind']
    const text = isPracticeKind(kind) ? parsePracticeText(kind, String(row['json'])) : null
    if (!isPracticeKind(kind) || text === null) {
      log.warn(`練習のお題 ${id} を読めません（形が違います）`)
      return null
    }
    const answer = row['answer']
    const answeredAt = row['answered_at']
    const review = row['review_json']
    return {
      id,
      kind,
      ...text,
      createdAt: String(row['created_at']),
      answer: typeof answer === 'string' ? answer : null,
      answeredAt: typeof answeredAt === 'string' ? answeredAt : null,
      review: typeof review === 'string' ? parsePracticeReview(review) : null,
    }
  }

  return {
    listPractice() {
      return selectAll.all().flatMap((row) => toQuestion(row) ?? [])
    },
    readPractice(id) {
      const row = selectOne.get(id)
      return row === undefined ? null : toQuestion(row)
    },
    addPractice(kind, text) {
      const createdAt = now()
      const { lastInsertRowid } = insert.run(kind, JSON.stringify(text), createdAt)
      return {
        id: Number(lastInsertRowid),
        kind,
        ...text,
        createdAt,
        answer: null,
        answeredAt: null,
        review: null,
      }
    },
    savePracticeAnswer(id, answer) {
      updateAnswer.run(answer, now(), id)
    },
    savePracticeReview(id, review) {
      return Number(updateReview.run(JSON.stringify(review), id, review.answer).changes) > 0
    },
    deleteUnansweredPractice(id) {
      return Number(deleteUnanswered.run(id).changes) > 0
    },
  }
}
