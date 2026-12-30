import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { type House, type HousePart, readHouse } from '../src/shared/house.js'
import { roomsOf, streetsOf } from '../src/shared/town-layout.js'

function house(id: number, source: House['source'] = 'own'): House {
  return {
    id,
    source,
    topic: { resident: 'ken', question: 'Why?', ja: '' },
    records: [],
    pending: null,
    createdAt: '',
    writtenAt: null,
    finishedAt: null,
  }
}

describe('街と広場', () => {
  it('空の街と、まだお題を選んでいない住人だけの街', () => {
    assert.deepEqual(streetsOf([]), { waiting: [], streets: [], completed: 0 })
    const waiting = [1, 2, 3, 4].map((id) => house(id, 'ai'))
    assert.deepEqual(streetsOf(waiting), {
      waiting: waiting.slice(0, 3),
      streets: [],
      completed: 0,
    })
  })

  it('「また今度」の人の場所にだけ次の人が入り、ほかの 2 人は動かない', () => {
    const ids = (houses: House[], seated: number[]) =>
      streetsOf(houses, seated).waiting.map((h) => h.id)
    const waiting = (...list: number[]) => list.map((id) => house(id, 'ai'))
    assert.deepEqual(ids(waiting(2, 3, 4, 5), [1, 2, 3]), [4, 2, 3])
    assert.deepEqual(ids(waiting(2, 3, 4, 5), [4, 2, 3]), [4, 2, 3])
    assert.deepEqual(ids(waiting(1, 3), [1, 2, 3]), [1, 3])
    assert.deepEqual(ids(waiting(1, 3, 6, 7), [1, 3]), [1, 3, 6])
    assert.deepEqual(ids(waiting(8), [1, 2, 3]), [8])
  })

  it('自分のお題と大きさを選んだ家は通りに並べる', () => {
    const started = house(1, 'ai')
    started.records.push({ type: 'size', size: 'two', at: '' })
    const waiting = house(2, 'ai')
    const own = house(3)
    assert.deepEqual(streetsOf([started, waiting, own]), {
      waiting: [waiting],
      streets: [[started, own]],
      completed: 0,
    })
  })

  it('最近の5軒が最初に並び、古い通りの完成数も入る', () => {
    const houses = Array.from({ length: 11 }, (_, i) => house(i + 1))
    const first = houses[0]
    assert.ok(first)
    first.finishedAt = '2026-12-29'
    assert.equal(streetsOf(houses.slice(0, 5)).streets.length, 1)
    assert.equal(streetsOf(houses.slice(0, 6)).streets.length, 2)
    const { streets, completed } = streetsOf(houses)
    assert.equal(completed, 1)
    assert.deepEqual(
      streets.map((street) => street.map((h) => h.id)),
      [[7, 8, 9, 10, 11], [2, 3, 4, 5, 6], [1]],
    )
  })
})

function part(id: number, card: HousePart['card'], parent: number | null = null): HousePart {
  return { id, card, parent, text: '', written: '', item: 'pot', guess: null, guessFixed: false }
}

describe('部屋の断面', () => {
  it('ワンルームは理由を3つ書いたときだけ3コーナーになる', () => {
    const state = readHouse([{ type: 'size', size: 'one', at: '' }])
    state.parts.push(part(1, 'why'), part(2, 'why'))
    assert.equal(roomsOf(state).length, 2)
    state.parts.push(part(3, 'why'))
    assert.equal(roomsOf(state).length, 3)
  })

  it('例に続けた明かりも同じ部屋に置き、まだ書いていない部屋は空ける', () => {
    const state = readHouse([{ type: 'size', size: 'three', at: '' }])
    const first = part(1, 'why')
    const second = part(2, 'why')
    const example = part(3, 'example', 2)
    const light = part(4, 'so', 3)
    state.parts.push(first, second, example, light)
    assert.deepEqual(roomsOf(state), [
      { reason: first, items: [], light: undefined },
      { reason: second, items: [example, light], light },
      { reason: undefined, items: [], light: undefined },
    ])
  })
})
