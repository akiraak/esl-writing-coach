import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildScene, outsideOf, outsideScene, townScene } from '../src/shared/diorama.js'
import { type HouseRecord, readHouse } from '../src/shared/house.js'

const words = {
  room: (n: number) => `room ${n}`,
  corner: (n: number) => `corner ${n}`,
  here: 'here',
  sign: 'sign',
  roof: 'roof',
  door: 'door',
  nextHouse: 'next',
}
const at = '2026-12-29T00:00:00.000Z'

/** 開いた印と閉じた印が合っているか（画面では XML として読むので、崩れると絵が出ない）。 */
function assertBalanced(svg: string): void {
  const open: string[] = []
  for (const m of svg.matchAll(/<(\/?)([a-zA-Z]+)[^>]*?(\/?)>/g)) {
    if (m[1] === '/') assert.equal(open.pop(), m[2])
    else if (m[3] !== '/') open.push(m[2] ?? '')
  }
  assert.deepEqual(open, [])
}

describe('街の絵', () => {
  it('書いた文の記号は逃がす（絵の文字列に印として混ざらない）', () => {
    const records: HouseRecord[] = [
      { type: 'size', size: 'two', at },
      {
        type: 'write',
        card: 'opinion',
        target: null,
        replaces: null,
        question: '',
        text: '<script>',
        reply: {
          text: '<b>&"x" is',
          say: '',
          understood: [],
          comment: '',
          tips: [],
          words: [],
          item: 'pot',
          guess: '',
        },
        questions: [],
        at,
      },
    ]
    const state = readHouse(records)
    assert.equal(state.parts.length, 1)
    const svg = buildScene(state, { target: null, fresh: null, finishing: false, words })
    assert.ok(!svg.includes('<b>'))
    assert.ok(svg.includes('&lt;b&gt;'))
    assertBalanced(svg)
    assertBalanced(outsideScene(outsideOf(state, 'ken')))
  })

  it('空の街でも、家が増えても描ける。家は 1 軒ずつリンクになる', () => {
    const view = outsideOf(readHouse([]), 'emma')
    for (const count of [0, 1, 20]) {
      const houses = Array.from({ length: count }, (_, i) => ({
        ...view,
        id: i + 1,
        label: 'a & b',
        done: i % 2 === 0,
      }))
      const { body } = townScene(houses, words)
      assert.equal(body.split('class="lot"').length - 1, count)
      assertBalanced(body)
    }
  })
})
