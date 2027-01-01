import type { IncomingMessage, ServerResponse } from 'node:http'
import { type HouseReplySlot, placeQuestions, planHouseTopics, toReplySlots } from '../ai/house.js'
import { log } from '../log.js'
import type { ParagraphStore } from '../paragraphs/store.js'
import {
  canDropGuess,
  canFinish,
  canRemove,
  canResize,
  canWrite,
  fixedQuestion,
  HOUSE_TOPIC_BATCH,
  type House,
  type HouseReply,
  type HouseSize,
  type HouseState,
  type HouseWriting,
  isHouseCard,
  isHouseSize,
  isResident,
  needsHouseTopics,
  nextFinishing,
  openGuess,
  partOf,
  phaseOf,
  questionFor,
  readHouse,
  slotsToAsk,
} from '../shared/house.js'
import { type ApiOptions, requireAi } from './api.js'
import { HttpError, isRecord, readJson, sendJson, stringField } from './http.js'

/**
 * エッセイの街の API（`docs/plans/archive/essay-town.md`）。決まりは `src/shared/house.ts` で、ブラウザと同じものをここでも確かめる。
 *
 * | メソッド・パス | 内容 |
 * |---|---|
 * | `GET /api/houses` | 家と待っている住人 → `{ houses, aiConfigured }` |
 * | `POST /api/houses` `{ topic?, resident? }` | お題があれば自分のお題で 1 軒始める → `{ house }`。無ければ、待っている住人が少ないときだけお題を作る → GET と同じ形 |
 * | `DELETE /api/houses/:id` | まだ始めていないお題を飛ばす |
 * | `PUT /api/houses/:id/size` `{ size }` | 家の大きさ |
 * | `POST /api/houses/:id/guess` `{ target, text }` | 次の質問の予想（空なら飛ばした） |
 * | `DELETE /api/houses/:id/guess/:target` | 予想の質問を消す（まだ答えていない間だけ） |
 * | `POST /api/houses/:id/turns` `{ card, target, replaces, text, turns }` | 1 文を書いて返事をもらう（`turns` = 知っている記録の数） |
 * | `DELETE /api/houses/:id/turns/:n` | 家具・明かりを取り外す |
 * | `POST /api/houses/:id/finish` | 住人の言い返しをもらい、つなぎを整える |
 * | `POST /api/houses/:id/move-in` | 引っ越し |
 * | `POST /api/houses/:id/reopen` | 完成した家を直すために、もう一度開ける |
 * | `POST /api/houses/:id/delete` | 建て始めた家も消す（印を付けて隠すだけ） |
 *
 * 1 軒を変えるものは、どれも `{ house }` を返す。決まりに合わない 409 `not_allowed`、待つ間に家が変わった 409 `text_changed`。
 */

const MAX_TEXT = 600
const MAX_TOPIC = 300

const GUESS = /^\/api\/houses\/(\d{1,9})\/guess\/(\d{1,9})$/
const HOUSE = /^\/api\/houses\/(\d{1,9})(?:\/(size|guess|turns|finish|move-in|reopen|delete))?$/
const TURN = /^\/api\/houses\/(\d{1,9})\/turns\/(\d{1,4})$/

const stocking = new WeakMap<ParagraphStore, Promise<void>>()

/** 待っている住人が少なければ、お題をまとめて作る（作っている途中なら、それを待つ）。 */
async function stockTopics(options: ApiOptions): Promise<void> {
  const { store } = options
  const running = stocking.get(store)
  if (running !== undefined) return running
  if (!needsHouseTopics(store.listHouses())) return
  const spec = planHouseTopics(HOUSE_TOPIC_BATCH, store.recentHouseTopics())
  const creating = requireAi(options)
    .createHouseTopics(spec)
    .then((topics) => {
      store.addHouses(topics, 'ai')
      log.info(`街のお題を作成: ${topics.length} 個`)
    })
    .finally(() => stocking.delete(store))
  stocking.set(store, creating)
  return creating
}

function requireHouse(store: ParagraphStore, id: number): House {
  const house = store.readHouse(id)
  if (house === null) throw new HttpError(404, 'not_found', `家がありません: ${id}`)
  return house
}

const notAllowed = () => new HttpError(409, 'not_allowed', '今はそれはできません')
const changed = () => new HttpError(409, 'text_changed', '家が変わったので、残していません')

function idField(body: unknown, name: string): number | null {
  const value = isRecord(body) ? body[name] : undefined
  if (value === undefined || value === null) return null
  if (!Number.isInteger(value)) throw new HttpError(400, 'bad_json', `${name} が不正です`)
  return value as number
}

const at = (options: ApiOptions) => (options.now ?? (() => new Date().toISOString()))()

/** 書いた後の家で、次に質問を作らせる所。仕上げを書き始めたら、もう作らせない。 */
function nextSlots(house: House, writing: HouseWriting, self: number): HouseReplySlot[] {
  const reply: HouseReply = {
    text: writing.text,
    say: '',
    understood: [],
    comment: '',
    tips: [],
    words: [],
    item: 'frame',
    guess: '',
  }
  const after = readHouse([
    ...house.records,
    { ...writing, at: '', type: 'write', question: '', reply, questions: [] },
  ])
  return nextFinishing(after) === 'hook' ? toReplySlots(slotsToAsk(after), self) : []
}

function questionOf(state: HouseState, { card, target }: HouseWriting): string {
  return (target === null ? fixedQuestion(card) : questionFor(state, { card, target })).en
}

async function write(id: number, body: unknown, options: ApiOptions): Promise<House> {
  const { store } = options
  const house = requireHouse(store, id)
  const card = isRecord(body) ? body['card'] : undefined
  if (!isHouseCard(card)) throw new HttpError(400, 'bad_json', 'card が不正です')
  const writing: HouseWriting = {
    card,
    target: idField(body, 'target'),
    replaces: idField(body, 'replaces'),
    text: stringField(body, 'text', MAX_TEXT).trim(),
  }
  if (writing.text === '') throw new HttpError(400, 'empty_text', '文が空です')
  const known = house.records.length
  if (idField(body, 'turns') !== known) throw changed()
  const state = readHouse(house.records)
  if (!canWrite(state, writing)) throw notAllowed()
  // AI が使えなくても・失敗しても、書いたものは残す
  store.saveHousePending(id, writing)
  const self = writing.replaces ?? known
  const question = questionOf(state, writing)
  const { reply, questions } = await requireAi(options).replyHouse({
    topic: house.topic,
    state,
    ...writing,
    question,
    guess: openGuess(state)?.guess ?? '',
    slots: nextSlots(house, writing, self),
  })
  const record = {
    ...writing,
    at: at(options),
    type: 'write' as const,
    question,
    reply,
    questions: placeQuestions(questions, self),
  }
  if (!store.appendHouseRecord(id, known, record)) throw changed()
  log.info(`街で返事: ${id}（${card}）`)
  return requireHouse(store, id)
}

/** 書き上げたエッセイを言い返してもらう。引っ越した後でも、つなぎが整っていなければ頼める。 */
async function retell(id: number, options: ApiOptions): Promise<House> {
  const { store } = options
  const house = requireHouse(store, id)
  const state = readHouse(house.records)
  if (!canFinish(state) || nextFinishing(state) !== null) throw notAllowed()
  const result = await requireAi(options).retellHouse({ topic: house.topic, state })
  const record = { at: at(options), type: 'retell' as const, retell: result }
  if (!store.appendHouseRecord(id, house.records.length, record)) throw changed()
  log.info(`街で言い返し: ${id}`)
  return requireHouse(store, id)
}

/** AI を呼ばない変更（大きさ・予想・取り外し・引っ越し）。 */
function change(
  id: number,
  options: ApiOptions,
  make: (state: HouseState) => Parameters<ParagraphStore['appendHouseRecord']>[2] | null,
): House {
  const { store } = options
  const house = requireHouse(store, id)
  const record = make(readHouse(house.records))
  if (record === null) throw notAllowed()
  if (!store.appendHouseRecord(id, house.records.length, record)) throw changed()
  return requireHouse(store, id)
}

function sizeField(body: unknown): HouseSize {
  const size = isRecord(body) ? body['size'] : undefined
  if (!isHouseSize(size)) throw new HttpError(400, 'bad_size', '家の大きさが不正です')
  return size
}

function addOwnHouse(body: unknown, options: ApiOptions): House {
  const question = stringField(body, 'topic', MAX_TOPIC).replace(/\s+/g, ' ').trim()
  if (question === '') throw new HttpError(400, 'empty_topic', 'お題が空です')
  const resident = isRecord(body) ? body['resident'] : undefined
  if (!isResident(resident)) throw new HttpError(400, 'bad_resident', '住人が不正です')
  const [id] = options.store.addHouses([{ question, ja: '', resident }], 'own')
  return requireHouse(options.store, id ?? -1)
}

/** `/api/houses` なら処理して true。 */
export async function handleHouseApi(
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string,
  options: ApiOptions,
): Promise<boolean> {
  const { store } = options
  const wrongMethod = () => new HttpError(405, 'method_not_allowed', '使えないメソッドです')
  const now = at(options)

  if (pathname === '/api/houses') {
    if (req.method === 'POST') {
      const body = await readJson(req)
      if (isRecord(body) && body['topic'] !== undefined) {
        sendJson(res, 200, { house: addOwnHouse(body, options) })
        return true
      }
      await stockTopics(options)
    } else if (req.method !== 'GET') throw wrongMethod()
    sendJson(res, 200, {
      houses: store.listHouses(),
      aiConfigured: (options.ai ?? null) !== null,
    })
    return true
  }

  const turn = TURN.exec(pathname)
  if (turn !== null) {
    if (req.method !== 'DELETE') throw wrongMethod()
    const target = Number(turn[2])
    const house = change(Number(turn[1]), options, (state) =>
      canRemove(state, target) ? { at: now, type: 'remove', target } : null,
    )
    sendJson(res, 200, { house })
    return true
  }

  const asked = GUESS.exec(pathname)
  if (asked !== null) {
    if (req.method !== 'DELETE') throw wrongMethod()
    const target = Number(asked[2])
    // 飛ばしたときと同じ記録を足す
    const house = change(Number(asked[1]), options, (state) =>
      canDropGuess(state, target) ? { at: now, type: 'guess', target, text: '' } : null,
    )
    sendJson(res, 200, { house })
    return true
  }

  const m = HOUSE.exec(pathname)
  if (m === null) return false
  const id = Number(m[1])
  const action = m[2]
  if (action === undefined) {
    if (req.method !== 'DELETE') throw wrongMethod()
    if (!store.skipHouse(id)) {
      requireHouse(store, id)
      throw new HttpError(409, 'already_written', 'もう始めたお題は飛ばせません')
    }
    res.writeHead(204, { 'cache-control': 'no-store' }).end()
    return true
  }
  if (req.method !== (action === 'size' ? 'PUT' : 'POST')) throw wrongMethod()
  const body = await readJson(req)
  if (action === 'turns') sendJson(res, 200, { house: await write(id, body, options) })
  else if (action === 'delete') {
    requireHouse(store, id)
    store.deleteHouse(id)
    log.info(`街の家を削除: ${id}`)
    res.writeHead(204, { 'cache-control': 'no-store' }).end()
  } else if (action === 'finish') sendJson(res, 200, { house: await retell(id, options) })
  else {
    const house = change(id, options, (state) => {
      if (action === 'size') {
        const size = sizeField(body)
        return canResize(state, size) ? { at: now, type: 'size', size } : null
      }
      if (action === 'guess') {
        const target = idField(body, 'target')
        const text = stringField(body, 'text', MAX_TEXT).trim()
        const part = partOf(state, target)
        if (target === null || part?.card !== 'why' || part.guess !== null) return null
        return state.movedIn ? null : { at: now, type: 'guess', target, text }
      }
      if (action === 'reopen') return state.movedIn ? { at: now, type: 'reopen' } : null
      return phaseOf(state) === 'retell' ? { at: now, type: 'move-in' } : null
    })
    if (action === 'move-in') log.info(`街で引っ越し: ${id}`)
    if (action === 'reopen') log.info(`街の家を直す: ${id}`)
    sendJson(res, 200, { house })
  }
  return true
}
