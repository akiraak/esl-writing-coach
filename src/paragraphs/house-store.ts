import type { DatabaseSync } from 'node:sqlite'
import {
  type House,
  type HouseRecord,
  type HouseTopic,
  type HouseWriting,
  parseHouseRecords,
  parseHouseTopic,
} from '../shared/house.js'
import { transaction } from './database.js'

/**
 * エッセイの街の家の保存（`docs/plans/archive/essay-town.md`）。パラグラフとは別で、`store.ts` の `createParagraphStore` が合成する。
 * 飛ばしたお題は消さずに印だけ付け、次のお題を作るときの「最近のお題」に使う。
 */

interface HouseRow {
  id: number
  topic_json: string
  source: string
  created_at: string
  pending_json: string | null
  records_json: string
  written_at: string | null
  finished_at: string | null
}

export interface HouseStore {
  /** 飛ばしたお題のほか全部（作った順）。 */
  listHouses(): House[]
  readHouse(id: number): House | null
  addHouses(topics: readonly HouseTopic[], source: House['source']): number[]
  /** 最近のお題の問い（新しい順。飛ばしたものも含む）。 */
  recentHouseTopics(): string[]
  /** 返事をもらう前の文を残す（AI が失敗しても消えない）。 */
  saveHousePending(id: number, writing: HouseWriting): void
  /**
   * 記録を足す。記録の数が `known` と違えば（別のタブで書いた）足さずに false。
   * 文の記録なら、待っていた文を消す。
   */
  appendHouseRecord(id: number, known: number, record: HouseRecord): boolean
  /** まだ始めていないお題を飛ばす（始めていれば false）。 */
  skipHouse(id: number): boolean
  /** 建て始めた家も消す（同じ印を付けて隠すだけ。戻すときは `skipped_at` を NULL にする）。無ければ false。 */
  deleteHouse(id: number): boolean
}

function toHouse(row: HouseRow): House | null {
  const topic = parseHouseTopic(row.topic_json)
  const records = parseHouseRecords(row.records_json)
  if (topic === null || records === null) return null
  return {
    id: row.id,
    topic,
    source: row.source === 'own' ? 'own' : 'ai',
    pending: row.pending_json === null ? null : (JSON.parse(row.pending_json) as HouseWriting),
    records,
    createdAt: row.created_at,
    writtenAt: row.written_at,
    finishedAt: row.finished_at,
  }
}

export function createHouseStore(db: DatabaseSync, now: () => string): HouseStore {
  const selectAll = db.prepare('SELECT * FROM houses WHERE skipped_at IS NULL ORDER BY id')
  const selectOne = db.prepare('SELECT * FROM houses WHERE id = ? AND skipped_at IS NULL')
  const selectRecent = db.prepare('SELECT topic_json FROM houses ORDER BY id DESC LIMIT 60')
  const insert = db.prepare('INSERT INTO houses (topic_json, source, created_at) VALUES (?, ?, ?)')
  const updatePending = db.prepare(
    'UPDATE houses SET pending_json = ?, written_at = ? WHERE id = ?',
  )
  const updateRecords = db.prepare(
    `UPDATE houses SET records_json = ?, written_at = ?,
       finished_at = CASE ? WHEN 'move-in' THEN ? WHEN 'reopen' THEN NULL ELSE finished_at END,
       pending_json = CASE WHEN ? THEN NULL ELSE pending_json END WHERE id = ?`,
  )
  const skip = db.prepare(
    `UPDATE houses SET skipped_at = ?
     WHERE id = ? AND skipped_at IS NULL AND written_at IS NULL AND records_json = '[]'`,
  )
  const hide = db.prepare('UPDATE houses SET skipped_at = ? WHERE id = ? AND skipped_at IS NULL')
  const readHouse = (id: number): House | null => {
    const row = selectOne.get(id) as unknown as HouseRow | undefined
    return row === undefined ? null : toHouse(row)
  }
  return {
    listHouses: () =>
      (selectAll.all() as unknown as HouseRow[]).flatMap((row) => toHouse(row) ?? []),
    readHouse,
    addHouses: (topics, source) =>
      transaction(db, () =>
        topics.map((topic) =>
          Number(insert.run(JSON.stringify(topic), source, now()).lastInsertRowid),
        ),
      ),
    recentHouseTopics: () =>
      (selectRecent.all() as unknown as { topic_json: string }[]).flatMap(
        (row) => parseHouseTopic(row.topic_json)?.question ?? [],
      ),
    saveHousePending(id, writing) {
      updatePending.run(JSON.stringify(writing), now(), id)
    },
    appendHouseRecord: (id, known, record) =>
      transaction(db, () => {
        const house = readHouse(id)
        if (house === null || house.records.length !== known) return false
        const at = now()
        updateRecords.run(
          JSON.stringify([...house.records, record]),
          at,
          record.type,
          at,
          record.type === 'write' ? 1 : 0,
          id,
        )
        return true
      }),
    skipHouse: (id) => Number(skip.run(now(), id).changes) > 0,
    deleteHouse: (id) => Number(hide.run(now(), id).changes) > 0,
  }
}
