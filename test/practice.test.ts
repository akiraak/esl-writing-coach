import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { AiOutputError } from '../src/ai/errors.js'
import {
  buildPracticePrompt,
  buildPracticeReplyPrompt,
  parsePairOutput,
  parsePracticeOutput,
  parsePracticeReplyOutput,
} from '../src/ai/practice.js'
import type { Role } from '../src/shared/outline-roles.js'
import {
  givenParts,
  guideOf,
  MODE_INTRO,
  needsStock,
  nextPractice,
  nextStep,
  PRACTICE_BATCH,
  PRACTICE_MODES,
  type PracticePair,
  parsePracticeTopic,
  parsePracticeTurns,
  planPairs,
  planPractice,
  supportParts,
  writtenPractice,
} from '../src/shared/practice.js'

const GIVEN = ['First, A.', 'For example, a.', 'Second, B.', 'For instance, b.']
const PAIR: PracticePair = {
  relation: 'contrast',
  first: ['First, A.', 'Second, B.'],
  second: ['First, C.', 'Second, D.'],
}
const entry = (id: number, writtenAt: string | null = null, given: string[] = []) => ({
  id,
  writtenAt,
  given,
  pair: null as PracticePair | null,
})
const parts = (...roles: Role[]) => roles.map((role) => ({ role, text: 'x' }))

describe('書く順番', () => {
  it('サポート → detail → 2 つ目のサポート → detail → 結論 → できあがり', () => {
    const order: Role[] = ['reason', 'example', 'reason', 'example', 'conclusion']
    for (const [i, role] of order.entries()) {
      assert.equal(nextStep(parts(...order.slice(0, i)), 'whole'), role)
    }
    assert.equal(nextStep(parts(...order), 'whole'), null)
  })

  it('指示は次の文に合わせる。1 つ目のサポートでは、お題の「すること」を出す', () => {
    const topic = { task: '利点を 1 つ挙げてください。', pair: null }
    assert.match(guideOf(topic, [], 'whole')?.ja ?? '', /^利点を 1 つ挙げてください。/)
    assert.match(guideOf(topic, parts('reason'), 'whole')?.instruction ?? '', /detail/)
    assert.match(guideOf(topic, parts('reason', 'example'), 'whole')?.starter ?? '', /^Second/)
    assert.equal(guideOf(topic, parts('conclusion'), 'whole'), null)
  })

  it('パーツの練習では、そのパーツを 1 回書いたら終わり', () => {
    for (const mode of ['topic', 'reason', 'example', 'conclusion'] as const) {
      assert.equal(nextStep([], mode), mode)
      assert.equal(nextStep(parts(mode), mode), null)
      assert.notEqual(guideOf({ task: 'する。', pair: null }, [], mode), null)
    }
    assert.equal(nextStep(parts('reason', 'example'), 'reason'), null)
  })

  it('始める前の説明は、どの種類にもある', () => {
    for (const mode of PRACTICE_MODES) {
      const { instruction, ja, starter } = MODE_INTRO[mode]
      assert.ok(instruction !== '' && ja !== '' && starter !== '', mode)
    }
  })

  it('パーツの練習では、書くのに要る文だけを見せる', () => {
    const texts = (mode: 'whole' | Role) => givenParts(GIVEN, mode).map((p) => p.text)
    assert.deepEqual(texts('whole'), [])
    assert.deepEqual(texts('reason'), [])
    assert.deepEqual(texts('example'), GIVEN.slice(0, 1))
    assert.deepEqual(texts('topic'), GIVEN)
    assert.deepEqual(texts('conclusion'), GIVEN)
  })
})

describe('お題の順番と補充', () => {
  it('まだ書いていないもののうち、いちばん前に作ったものを出す', () => {
    assert.equal(nextPractice([entry(5), entry(3), entry(1, 'x')], 'whole')?.id, 3)
    assert.equal(nextPractice([entry(1, 'x')], 'whole'), null)
  })

  it('topic sentence の練習は、ほかの練習と重ならないように後ろから出す', () => {
    const entries = [entry(3, null, GIVEN), entry(2, null, GIVEN), entry(1, null, GIVEN)]
    assert.equal(nextPractice(entries, 'topic')?.id, 3)
    assert.equal(nextPractice(entries, 'example')?.id, 1)
  })

  it('まだ書いていないお題が 3 つ以下になったら補充する', () => {
    assert.equal(needsStock([entry(1), entry(2), entry(3), entry(4, 'x')], 'whole'), true)
    assert.equal(needsStock([entry(1), entry(2), entry(3), entry(4)], 'whole'), false)
  })

  it('見せる文の無い前のお題は、全体とサポートの練習だけで使う', () => {
    const entries = [entry(1), entry(2), entry(3), entry(4), entry(5, null, GIVEN)]
    assert.equal(nextPractice(entries, 'reason')?.id, 1)
    assert.equal(needsStock(entries, 'reason'), false)
    for (const mode of ['topic', 'example', 'conclusion'] as const) {
      assert.equal(nextPractice(entries, mode)?.id, 5)
      assert.equal(needsStock(entries, mode), true)
    }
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
    const kept = { topic: 'Cities have advantages.', ja: '訳', task: 'する。' }
    const [support1, detail1, support2, detail2] = GIVEN
    const good = { ...kept, support1, detail1, support2, detail2 }
    const out = (topics: unknown) => JSON.stringify({ topics })
    assert.deepEqual(
      parsePracticeOutput(
        out([
          good,
          { ...good, topic: 'cities have advantages.' },
          { ...good, topic: 'Cooking is fun.' },
          { ...good, topic: '都市 is good.' },
          { ...good, topic: 'Pets are good.', task: ' ' },
          { ...good, topic: 'Pets are good.', detail2: '' },
          { ...good, topic: 'Pets are good.', support1: 'First, 安い.' },
          null,
        ]),
        spec,
      ),
      [{ ...kept, given: GIVEN, pair: null }],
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
      previous: null,
      topic: 'Topic.',
      parts: [{ role: 'reason', text: 'First, A.' }],
      step: 'example',
      text: 'I ate 安い food.',
    })
    assert.match(prompt, /topic sentence: Topic\.\nsupport: First, A\./)
    assert.match(prompt, /## 今書く文\ndetail\n/)
    assert.match(prompt, /<text>\nI ate 安い food\.\n<\/text>/)
  })

  it('topic sentence を書く練習では、お題の topic sentence を渡さない', () => {
    const input = {
      previous: null,
      topic: null,
      parts: givenParts(GIVEN, 'topic'),
      step: 'topic',
      text: 'x',
    } as const
    const prompt = buildPracticeReplyPrompt(input)
    assert.doesNotMatch(prompt, /topic sentence: /)
    assert.match(prompt, /support: Second, B\./)
    assert.match(prompt, /## 今書く文\ntopic sentence\n/)
    const topic = { role: 'topic sentence', text: 'Cities are good.' }
    assert.equal(parsePracticeReplyOutput(out({ parts: [topic] }), 'topic').parts[0]?.role, 'topic')
    assert.throws(() => parsePracticeReplyOutput(out({ parts: [topic, support] }), 'topic'))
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
    const bad: [object, Role][] = [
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
    const topic = { topic: 'T.', ja: '訳', task: 'する。', given: GIVEN, pair: null }
    const turns = [{ text: 'a', comment: 'b', parts: parts('reason'), tips: ['c'] }]
    assert.deepEqual(parsePracticeTopic(JSON.stringify(topic)), topic)
    assert.deepEqual(parsePracticeTurns(JSON.stringify(turns)), turns)
    for (const bad of ['{', '[1]', '{}']) {
      assert.equal(parsePracticeTopic(bad), null)
      assert.equal(parsePracticeTurns(bad), null)
    }
  })
})

describe('writtenPractice', () => {
  it('書いたものだけを、最後に書いた順に並べる', () => {
    const entries = [
      { id: 3, writtenAt: '2026-12-07T10:00:00Z' },
      { id: 2, writtenAt: null },
      { id: 1, writtenAt: '2026-12-08T10:00:00Z' },
    ]
    assert.deepEqual(
      writtenPractice(entries).map((e) => e.id),
      [1, 3],
    )
  })
})

describe('2 つ目のパラグラフの topic sentence', () => {
  it('組のお題はこの練習だけで使い、1 回書いたら終わり', () => {
    const entries = [entry(1, null, GIVEN), { ...entry(2), pair: PAIR }]
    assert.equal(nextPractice(entries, 'second')?.id, 2)
    for (const mode of ['whole', 'topic', 'reason', 'example', 'conclusion'] as const) {
      assert.equal(nextPractice(entries, mode)?.id, 1)
    }
    assert.equal(nextStep([], 'second'), 'topic')
    assert.equal(nextStep(parts('topic'), 'second'), null)
  })

  it('書き出しの例は 2 つのパラグラフの関係に合わせる', () => {
    const starter = (relation: PracticePair['relation']) =>
      guideOf({ task: '', pair: { ...PAIR, relation } }, [], 'second')?.starter ?? ''
    assert.match(starter('contrast'), /^Despite/)
    assert.match(starter('compare'), /^While/)
    assert.match(starter('add'), /^In addition to/)
  })

  it('10 個のうち、反対の面 6・比べる 2・付け加える 2', () => {
    const { items } = planPairs([])
    const count = (name: string) => items.filter((i) => i.pattern.startsWith(`${name}:`)).length
    assert.deepEqual([count('contrast'), count('compare'), count('add')], [6, 2, 2])
  })

  it('お題の出力を確かめ、保存した形を読める', () => {
    const good = {
      relation: 'contrast',
      topic: 'T.',
      ja: '訳',
      first1: 'First, A.',
      first2: 'Second, B.',
      second1: 'First, C.',
      second2: 'Second, D.',
    }
    const out = (topics: unknown) => JSON.stringify({ topics })
    const spec = planPairs(['Old.'])
    const topics = parsePairOutput(
      out([
        good,
        { ...good, topic: 'old.' },
        { ...good, topic: 'U.', relation: 'x' },
        { ...good, topic: 'U.', second2: '' },
        { ...good, topic: 'U.', first1: 'First, 安い.' },
      ]),
      spec,
    )
    const topic = { topic: 'T.', ja: '訳', task: '', given: [], pair: PAIR }
    assert.deepEqual(topics, [topic])
    assert.deepEqual(parsePracticeTopic(JSON.stringify(topic)), topic)
    const broken = { ...topic, pair: { ...PAIR, second: [] } }
    assert.equal(parsePracticeTopic(JSON.stringify(broken)), null)
    assert.throws(() => parsePairOutput(out([]), spec), AiOutputError)
  })

  it('返事には 2 つのパラグラフを分けて渡す', () => {
    const prompt = buildPracticeReplyPrompt({
      previous: { topic: 'T.', parts: supportParts(PAIR.first) },
      topic: null,
      parts: supportParts(PAIR.second),
      step: 'topic',
      text: 'x',
    })
    assert.match(prompt, /## パラグラフ 1\ntopic sentence: T\.\nsupport: First, A\./)
    assert.match(prompt, /## パラグラフ 2（topic sentence はこれから書く）\nsupport: First, C\./)
  })
})
