import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { AiOutputError } from '../src/ai/errors.js'
import {
  buildPracticePrompt,
  buildPracticeReplyPrompt,
  parsePracticeOutput,
  parsePracticeReplyOutput,
} from '../src/ai/practice.js'
import {
  guideOf,
  needsStock,
  nextPractice,
  nextStep,
  PRACTICE_BATCH,
  type PracticeRole,
  parsePracticeTopic,
  parsePracticeTurns,
  planPractice,
} from '../src/shared/practice.js'

const entry = (id: number, writtenAt: string | null = null) => ({ id, writtenAt })
const parts = (...roles: PracticeRole[]) => roles.map((role) => ({ role, text: 'x' }))

describe('書く順番', () => {
  it('サポート → detail → 2 つ目のサポート → detail → 結論 → できあがり', () => {
    const order: PracticeRole[] = ['reason', 'example', 'reason', 'example', 'conclusion']
    for (const [i, role] of order.entries()) {
      assert.equal(nextStep(parts(...order.slice(0, i))), role)
    }
    assert.equal(nextStep(parts(...order)), null)
  })

  it('指示は次の文に合わせる。1 つ目のサポートでは、お題の「すること」を出す', () => {
    const topic = { task: '利点を 1 つ挙げてください。' }
    assert.match(guideOf(topic, [])?.ja ?? '', /^利点を 1 つ挙げてください。/)
    assert.match(guideOf(topic, parts('reason'))?.instruction ?? '', /detail/)
    assert.match(guideOf(topic, parts('reason', 'example'))?.starter ?? '', /^Second/)
    assert.equal(guideOf(topic, parts('conclusion')), null)
  })
})

describe('お題の順番と補充', () => {
  it('まだ書いていないもののうち、いちばん前に作ったものを出す', () => {
    assert.equal(nextPractice([entry(5), entry(3), entry(1, 'x')])?.id, 3)
    assert.equal(nextPractice([entry(1, 'x')]), null)
  })

  it('まだ書いていないお題が 3 つ以下になったら補充する', () => {
    assert.equal(needsStock([entry(1), entry(2), entry(3), entry(4, 'x')]), true)
    assert.equal(needsStock([entry(1), entry(2), entry(3), entry(4)]), false)
  })
})

describe('お題の生成', () => {
  it('分野は重ならずに選び、最近のものは 40 個まで渡す', () => {
    for (const random of [() => 0, () => 0.5, () => 0.999]) {
      const { items } = planPractice([], random)
      assert.equal(new Set(items.map((i) => i.field)).size, PRACTICE_BATCH)
    }
    const spec = planPractice(Array.from({ length: 50 }, (_, i) => `T${i}.`))
    assert.equal(spec.recent.length, 40)
    const prompt = buildPracticePrompt(spec)
    assert.ok(prompt.includes(`1. ${spec.items[0]?.field} ／ 利点`))
    assert.match(prompt, /- T0\./)
    assert.doesNotMatch(buildPracticePrompt(planPractice([])), /最近の/)
  })

  it('使えないもの・重なるものを落とす。1 つも残らなければ受け取らない', () => {
    const spec = planPractice(['Cooking is fun.'])
    const good = { topic: 'Cities have advantages.', ja: '訳', task: 'する。' }
    const out = (topics: unknown) => JSON.stringify({ topics })
    assert.deepEqual(
      parsePracticeOutput(
        out([
          good,
          { ...good, topic: 'cities have advantages.' },
          { ...good, topic: 'Cooking is fun.' },
          { ...good, topic: '都市 is good.' },
          { ...good, topic: 'Pets are good.', task: ' ' },
          null,
        ]),
        spec,
      ),
      [good],
    )
    for (const bad of ['x', '[]', out([]), out(undefined)]) {
      assert.throws(() => parsePracticeOutput(bad, spec), AiOutputError)
    }
  })
})

describe('書いた文への返事', () => {
  const out = (value: object) => JSON.stringify({ comment: 'よい', parts: [], tips: [], ...value })
  const support = { role: 'support', text: 'First, food is cheap.' }
  const detail = { role: 'detail', text: 'For example, I ate takoyaki.' }

  it('ここまでのパラグラフと今書く文を、授業の呼び方で渡す', () => {
    const prompt = buildPracticeReplyPrompt({
      topic: 'Topic.',
      parts: [{ role: 'reason', text: 'First, A.' }],
      step: 'example',
      text: 'I ate 安い food.',
    })
    assert.match(prompt, /topic sentence: Topic\.\nsupport: First, A\./)
    assert.match(prompt, /## 今書く文\ndetail\n/)
    assert.match(prompt, /<text>\nI ate 安い food\.\n<\/text>/)
  })

  it('サポートの所では、サポートと detail に分けられる。tips は 4 つまで', () => {
    const reply = parsePracticeReplyOutput(
      out({ parts: [support, detail], tips: ['a', ' ', 'b', 'c', 'd', 'e'] }),
      'reason',
    )
    assert.deepEqual(
      reply.parts.map((p) => p.role),
      ['reason', 'example'],
    )
    assert.deepEqual(reply.tips, ['a', 'b', 'c', 'd'])
  })

  it('文にできなかったときは空。役割の並びが違う・日本語が残るときは受け取らない', () => {
    assert.deepEqual(parsePracticeReplyOutput(out({}), 'reason').parts, [])
    const bad: [object, PracticeRole][] = [
      [{ parts: [detail] }, 'reason'],
      [{ parts: [support, support] }, 'reason'],
      [{ parts: [detail, support] }, 'example'],
      [{ parts: [{ ...support, text: '安い food.' }] }, 'reason'],
      [{ parts: [{ ...support, role: 'reason' }] }, 'reason'],
      [{ comment: '' }, 'reason'],
    ]
    for (const [value, step] of bad) {
      assert.throws(() => parsePracticeReplyOutput(out(value), step), AiOutputError)
    }
  })
})

describe('保存した JSON', () => {
  it('同じものを読める。壊れていれば null', () => {
    const topic = { topic: 'T.', ja: '訳', task: 'する。' }
    const turns = [{ text: 'a', comment: 'b', parts: parts('reason'), tips: ['c'] }]
    assert.deepEqual(parsePracticeTopic(JSON.stringify(topic)), topic)
    assert.deepEqual(parsePracticeTurns(JSON.stringify(turns)), turns)
    for (const bad of ['{', '[1]', '{}']) {
      assert.equal(parsePracticeTopic(bad), null)
      assert.equal(parsePracticeTurns(bad), null)
    }
  })
})
