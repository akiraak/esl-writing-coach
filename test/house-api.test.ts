import assert from 'node:assert/strict'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, before, beforeEach, describe, it } from 'node:test'
import type { Ai } from '../src/ai/client.js'
import { AiApiError } from '../src/ai/errors.js'
import { openDatabase } from '../src/paragraphs/database.js'
import { createParagraphStore, type ParagraphStore } from '../src/paragraphs/store.js'
import { createAppHandler, listen } from '../src/server/server.js'
import { type House, type HouseCard, readHouse } from '../src/shared/house.js'

/** 街の API を、偽の AI で叩く（DB は `:memory:`）。 */
let server: Server
let base: string
let store: ParagraphStore
let ai: Partial<Ai> | null

const replyHouse: Ai['replyHouse'] = async (input) => ({
  reply: {
    text: input.text,
    say: 'Nice!',
    understood: ['分かった'],
    comment: '良い',
    tips: [],
    words: [],
    item: 'pot',
    guess: '',
  },
  questions: input.slots.slice(0, 1).map((s) => ({ ...s, en: 'Really?', ja: '本当？' })),
})

before(async () => {
  let handler: ReturnType<typeof createAppHandler> | null = null
  server = await listen(
    (req, res) => {
      const { port } = server.address() as AddressInfo
      handler = createAppHandler({
        port,
        store,
        webDir: 'web',
        bundleDir: 'web',
        ai: ai as Ai | null,
      })
      handler(req, res)
    },
    0,
    '127.0.0.1',
  )
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/houses`
})
after(() => server.close())
beforeEach(() => {
  store = createParagraphStore(openDatabase(':memory:'))
  ai = { replyHouse }
})

async function call(method: string, path = '', body: unknown = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', 'x-esl-request': '1' },
    ...(method === 'GET' ? {} : { body: JSON.stringify(body) }),
  })
  const json = res.status === 204 ? {} : ((await res.json()) as Record<string, unknown>)
  return { status: res.status, error: json['error'], house: json['house'] as House, json }
}

async function start(): Promise<number> {
  const { house } = await call('POST', '', { topic: ' My  topic ', resident: 'ken' })
  await call('PUT', `/${house.id}/size`, { size: 'two' })
  return house.id
}
const turn = (id: number, card: HouseCard, target: number | null, turns: number, text = 'I do.') =>
  call('POST', `/${id}/turns`, { card, target, text, turns })

describe('街の API', () => {
  it('お題は、待っている住人が少ないときだけ作る', async () => {
    let calls = 0
    ai = {
      async createHouseTopics(spec) {
        calls += 1
        return spec.items.map((_, i) => ({ question: `Q${i}?`, ja: '問い', resident: 'leo' }))
      },
    }
    const [a, b] = await Promise.all([call('POST'), call('POST')])
    assert.equal((a.json['houses'] as House[]).length, 10)
    assert.equal((b.json['houses'] as House[]).length, 10)
    await call('POST')
    assert.equal(calls, 1)
  })

  it('自分のお題で始め、書いて、家が建つ', async () => {
    const id = await start()
    const { status, house } = await turn(id, 'opinion', null, 1, 'I like it')
    assert.equal(status, 200)
    assert.deepEqual(house.topic, { question: 'My topic', ja: '', resident: 'ken' })
    assert.equal(house.pending, null)
    const state = readHouse(house.records)
    assert.equal(state.parts[0]?.text, 'I like it')
    // 「今書いた文」への質問は、建った文の id になる
    assert.deepEqual(state.questions, [{ card: 'why', target: 1, en: 'Really?', ja: '本当？' }])
    const list = await call('GET')
    assert.deepEqual((list.json['houses'] as House[])[0], house)
  })

  it('決まりに合わない文・古い画面からの文は断り、何も残さない', async () => {
    const id = await start()
    assert.equal((await turn(id, 'why', 1, 1)).error, 'not_allowed')
    assert.equal((await turn(id, 'opinion', null, 0)).error, 'text_changed')
    assert.equal((await turn(id, 'opinion', null, 1, '  ')).error, 'empty_text')
    assert.equal(store.readHouse(id)?.pending, null)
    assert.equal((await turn(99, 'opinion', null, 0)).status, 404)
  })

  it('AI が失敗しても、書いた文は残る', async () => {
    const id = await start()
    ai = { replyHouse: () => Promise.reject(new AiApiError('混んでいます')) }
    assert.equal((await turn(id, 'opinion', null, 1, 'Kept')).error, 'ai_error')
    assert.equal(store.readHouse(id)?.pending?.text, 'Kept')
    ai = null
    assert.equal((await turn(id, 'opinion', null, 1, 'Kept 2')).error, 'ai_not_configured')
    assert.equal(store.readHouse(id)?.pending?.text, 'Kept 2')
    assert.equal(store.readHouse(id)?.records.length, 1)
  })

  it('返事を待つ間に家が変わったら、返事を残さない', async () => {
    const id = await start()
    ai = {
      async replyHouse(input) {
        await call('PUT', `/${id}/size`, { size: 'three' })
        return replyHouse(input)
      },
    }
    assert.equal((await turn(id, 'opinion', null, 1)).error, 'text_changed')
    assert.equal(store.readHouse(id)?.records.length, 2)
  })

  it('予想・取り外し・言い返し・引っ越し', async () => {
    const id = await start()
    let turns = 1
    const put = async (card: HouseCard, target: number | null) => {
      const res = await turn(id, card, target, turns)
      assert.equal(res.status, 200, card)
      turns = res.house.records.length
      return turns - 1
    }
    const opinion = await put('opinion', null)
    const rooms: number[] = []
    for (let i = 0; i < 2; i++) {
      const room = await put('why', opinion)
      const guess = await call('POST', `/${id}/guess`, { target: room, text: i ? '' : 'Why?' })
      assert.equal(guess.status, 200)
      // 同じ部屋の予想は 1 回だけ
      assert.equal((await call('POST', `/${id}/guess`, { target: room })).error, 'not_allowed')
      turns = guess.house.records.length
      if (i === 0) {
        // 予想した質問の答えは、サポートの 1 つになる。答えた質問は消せない
        const own = await put('own', room)
        assert.equal((await call('DELETE', `/${id}/guess/${room}`)).error, 'not_allowed')
        assert.equal((await turn(id, 'example', room, turns)).error, 'not_allowed')
        turns = (await call('DELETE', `/${id}/turns/${own}`)).house.records.length
        // まだ答えていなければ消せる（1 回だけ）
        const dropped = await call('DELETE', `/${id}/guess/${room}`)
        assert.equal(dropped.status, 200)
        assert.equal((await call('DELETE', `/${id}/guess/${room}`)).error, 'not_allowed')
        turns = dropped.house.records.length
        assert.equal((await turn(id, 'own', room, turns)).error, 'not_allowed')
      }
      for (const detail of ['example', 'number'] as const) {
        // サポートと detail がそろうまで、仕上げは書けない
        assert.equal((await turn(id, 'hook', null, turns)).error, 'not_allowed')
        await put(detail, await put('support', room))
      }
      rooms.push(room)
    }
    assert.equal((await call('DELETE', `/${id}/turns/${rooms[0]}`)).error, 'not_allowed')
    assert.equal((await call('POST', `/${id}/finish`)).error, 'not_allowed')
    assert.equal((await call('POST', `/${id}/move-in`)).error, 'not_allowed')
    for (const card of ['hook', 'thesis', 'conclusion'] as const) await put(card, null)
    ai = {
      retellHouse: async () => ({ say: 'You think so.', rooms: [], sentences: [], notes: [] }),
    }
    const told = await call('POST', `/${id}/finish`)
    assert.equal(readHouse(told.house.records).retell?.say, 'You think so.')
    const moved = await call('POST', `/${id}/move-in`)
    assert.notEqual(moved.house.finishedAt, null)
    assert.equal((await turn(id, 'but', opinion, moved.house.records.length)).error, 'not_allowed')
    // 「直す」でもう一度開けると書き直せて、また引っ越せる
    const open = await call('POST', `/${id}/reopen`)
    assert.equal(open.status, 200)
    assert.equal(open.house.finishedAt, null)
    assert.equal((await call('POST', `/${id}/reopen`)).error, 'not_allowed')
    ai = { replyHouse }
    const again = await call('POST', `/${id}/turns`, {
      card: 'opinion',
      target: null,
      replaces: opinion,
      text: 'New opinion.',
      turns: open.house.records.length,
    })
    assert.equal(again.status, 200)
    assert.equal(readHouse(again.house.records).retell, null)
    const back = await call('POST', `/${id}/move-in`)
    assert.notEqual(back.house.finishedAt, null)
    assert.ok(readHouse(back.house.records).movedIn)
  })

  it('飛ばせるのは、まだ始めていないお題だけ', async () => {
    const [waiting] = store.addHouses([{ question: 'Q?', ja: '問い', resident: 'leo' }], 'ai')
    assert.equal((await call('DELETE', `/${waiting}`)).status, 204)
    assert.equal((await call('DELETE', `/${waiting}`)).status, 404)
    assert.deepEqual(store.recentHouseTopics(), ['Q?'])
    assert.equal((await call('DELETE', `/${await start()}`)).error, 'already_written')
  })

  it('建て始めた家を消すと、どこにも出ない', async () => {
    const id = await start()
    const other = await start()
    assert.equal((await call('DELETE', `/${id}/delete`)).status, 405)
    assert.equal((await call('POST', `/${id}/delete`)).status, 204)
    assert.deepEqual(
      ((await call('GET')).json['houses'] as House[]).map((house) => house.id),
      [other],
    )
    assert.equal((await turn(id, 'opinion', null, 1)).status, 404)
    assert.equal((await call('POST', `/${id}/delete`)).status, 404)
  })

  it('返事を待つ間に消した家には、返事を残さない', async () => {
    const id = await start()
    ai = {
      async replyHouse(input) {
        store.deleteHouse(id)
        return replyHouse(input)
      },
    }
    assert.equal((await turn(id, 'opinion', null, 1)).error, 'text_changed')
    assert.deepEqual((await call('GET')).json['houses'], [])
  })

  it('形の違うものは 400', async () => {
    const id = await start()
    assert.equal((await call('PUT', `/${id}/size`, { size: 'ten' })).error, 'bad_size')
    assert.equal((await call('POST', '', { topic: ' ' })).error, 'empty_topic')
    assert.equal((await call('POST', '', { topic: 'T', resident: 'bob' })).error, 'bad_resident')
    assert.equal((await call('GET', `/${id}/size`)).status, 405)
  })
})
