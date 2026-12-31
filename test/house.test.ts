import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  canFinish,
  canRemove,
  canResize,
  canWrite,
  contentsOf,
  dealHand,
  essayOf,
  guessTarget,
  HAND_SIZE,
  HOUSE_SIZES,
  type House,
  type HouseCard,
  type HouseQuestion,
  type HouseRecord,
  type HouseSize,
  type HouseState,
  handBoxes,
  handCard,
  hasOtherCards,
  isLit,
  needsHouseTopics,
  nextFinishing,
  nextNeeded,
  paragraphCount,
  parseHouseRecords,
  parseHouseTopic,
  partSlot,
  phaseOf,
  placesFor,
  questionFor,
  readHouse,
  reasonsOf,
  SIZE_RULE,
  slotsToAsk,
  termOf,
  wordsWritten,
} from '../src/shared/house.js'

const at = '2026-12-29T00:00:00.000Z'
const size = (value: HouseSize): HouseRecord => ({ at, type: 'size', size: value })
const guess = (target: number, text = ''): HouseRecord => ({ at, type: 'guess', target, text })
function write(
  card: HouseCard,
  target: number | null,
  options: {
    text?: string
    replaces?: number
    guess?: string
    questions?: HouseQuestion[]
    understood?: string[]
  } = {},
): HouseRecord {
  const text = options.text ?? `${card} text.`
  return {
    at,
    type: 'write',
    card,
    target,
    replaces: options.replaces ?? null,
    text: `${card} written`,
    question: 'Why?',
    questions: options.questions ?? [],
    reply: {
      text,
      say: 'Nice!',
      understood: options.understood ?? [],
      comment: '',
      tips: [],
      words: [],
      item: 'pot',
      guess: options.guess ?? '',
    },
  }
}

/** 2 部屋の家の途中（看板 = 1・部屋 1 = 2・サポート = 4・その例 = 5・部屋 2 = 6・サポート = 8）。 */
const TWO: HouseRecord[] = [
  size('two'),
  write('opinion', null),
  write('why', 1),
  guess(2, 'How much?'),
  write('support', 2),
  write('example', 4),
  write('why', 1),
  guess(6),
  write('support', 6),
]
/** `TWO` に続けて、仕上げに進めるまで（数字 = 9・サポート = 10, 12・その下 = 11, 13）。 */
const FULL: HouseRecord[] = [
  ...TWO,
  write('number', 8),
  write('support', 2),
  write('who', 10),
  write('support', 6),
  write('so', 12),
]

/** 決まりのとおりに、でたらめに 1 軒建てる。`greedy` なら置けるだけ置く。 */
function build(value: HouseSize, random: () => number, greedy: boolean) {
  const records: HouseRecord[] = [size(value)]
  let state = readHouse(records)
  const push = (record: HouseRecord) => {
    records.push(record)
    state = readHouse(records)
  }
  const put = (card: HouseCard, target: number | null) => {
    assert.ok(canWrite(state, { card, target, replaces: null }), `${value}: ${card}`)
    push(write(card, target))
  }
  for (let steps = 0; steps < 60; steps++) {
    const phase = phaseOf(state)
    if (phase === 'opinion') put('opinion', null)
    else if (phase === 'room') put('room', 1)
    else if (phase === 'guess') {
      push(guess(guessTarget(state)?.id ?? -1, random() < 0.5 ? 'Why?' : ''))
    } else if (phase === 'cards') {
      const hand = dealHand(state, [], random)
      assert.equal(new Set(hand.map((q) => q.card)).size, hand.length)
      assert.ok(hand.length <= HAND_SIZE)
      const own = placesFor(state, 'own')
      checkBoxes(records, state, [
        ...hand,
        ...own.map((target) => questionFor(state, { card: 'own', target })),
      ])
      if (canFinish(state) && (!greedy || hand.length + own.length === 0)) put('hook', null)
      else {
        assert.ok(hand.length > 0, `${value}: 行き止まり`)
        // 最短では、足りないものだけを置く
        const needed = nextNeeded(state)
        const chosen = greedy ? hand[Math.floor(random() * hand.length)] : needed
        // 足りないものがあれば、手札の 1 枚は必ずどれかを埋める（detail なら、まだ無いサポートの）
        if (needed !== null) {
          const detail = ['example', 'who', 'number'].includes(needed.card)
          assert.ok(
            hand.some((q) =>
              detail ? contentsOf(state, q.target).length === 0 : q.card === needed.card,
            ),
          )
        }
        if (greedy && own.length > 0 && random() < 0.3) put('own', own[0] ?? null)
        else put(chosen?.card ?? 'why', chosen?.target ?? null)
      }
    } else if (phase === 'finishing') put(nextFinishing(state) ?? 'hook', null)
    else break
  }
  assert.equal(phaseOf(state), 'retell')
  return { records, state }
}
/** 箱の並びと点線が、答えを建てたときのエッセイのとおりか。 */
function checkBoxes(records: HouseRecord[], state: HouseState, questions: HouseQuestion[]) {
  const boxes = handBoxes(state, questions)
  const cards = boxes.flatMap((b) => b.cards.map((c) => c.question))
  assert.equal(cards.length, questions.length)
  assert.deepEqual(new Set(cards), new Set(questions))
  const paragraphs = essayOf(state).length
  let last = -1
  for (const box of boxes) {
    for (const { question } of box.cards) {
      const after = essayOf(readHouse([...records, write(question.card, question.target)]))
      const paragraph = after.findIndex((p) => p.some((s) => s.id === records.length))
      const sentence = after[paragraph]?.findIndex((s) => s.id === records.length) ?? -1
      assert.equal(after.length, paragraphs + (box.head === null ? 1 : 0), question.card)
      if (box.head !== null) assert.equal(after[paragraph]?.[0]?.id, box.head.id)
      // 塀が無い今の家での順番（パラグラフ → 文）。後ろに入るものほど大きい
      const place = (question.card === 'but' ? 99 : paragraph) * 100 + sentence
      assert.ok(place >= last, `${question.card}: ${place} < ${last}`)
      last = place
    }
  }
}
/** 本論のパラグラフごとの札（`TS S1 D1 S2 D2`）。 */
const bodyTerms = (state: HouseState) =>
  essayOf(state)
    .filter((p) => p.some((s) => s.card === 'why'))
    .map((p) =>
      p
        .map((s) => {
          const part = state.parts.find((x) => x.id === s.id)
          return part === undefined ? '' : termOf(state, partSlot(part), part.id)
        })
        .join(' '),
    )

/** 途中の家を、足りないものだけを足して、仕上げに進めるまで建てる。 */
function finish(start: readonly HouseRecord[]): HouseState {
  const records = [...start]
  for (let steps = 0; steps < 20; steps++) {
    const state = readHouse(records)
    const asked = guessTarget(state)
    const next = nextNeeded(state)
    if (asked !== undefined) records.push(guess(asked.id))
    else if (next === null) return state
    else {
      assert.ok(canWrite(state, { ...next, replaces: null }))
      records.push(write(next.card, next.target))
    }
  }
  throw new Error('行き止まり')
}

/** 種の決まった乱数（失敗を同じ形で出せるように）。 */
function seeded(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let x = Math.imul(a ^ (a >>> 15), 1 | a)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

describe('エッセイの街の決まり', () => {
  it('どの大きさでも行き止まりが無く、文の数は仕様のとおり', () => {
    const expected = { one: [11, 16], two: [14, 16], three: [19, 21] }
    for (const value of HOUSE_SIZES) {
      const random = seeded(1)
      const counts: number[] = []
      for (let i = 0; i < 600; i++) {
        const { state } = build(value, random, i % 6 !== 0)
        counts.push(state.parts.length)
        for (const reason of reasonsOf(state)) {
          assert.ok(contentsOf(state, reason.id).length <= SIZE_RULE[value].cap)
        }
        // 授業の数: 本論が 1 つならサポート 3 つ、2 つ以上ならそれぞれに 2 つ。どれにも detail
        const terms = bodyTerms(state)
        if (value === 'one') assert.match(terms.join('/'), /^TS S1( D1)+ S2( D2)+ S3( D3)+$/)
        else assert.deepEqual(terms, Array(SIZE_RULE[value].reasons).fill('TS S1 D1 S2 D2'))
      }
      assert.deepEqual([Math.min(...counts), Math.max(...counts)], expected[value], value)
    }
  })

  it('記録から今の家を作る。返事が空の文は建たない', () => {
    const state = readHouse(TWO)
    assert.deepEqual(
      state.parts.map((p) => [p.id, p.card, p.parent]),
      [
        [1, 'opinion', null],
        [2, 'why', 1],
        [4, 'support', 2],
        [5, 'example', 4],
        [6, 'why', 1],
        [8, 'support', 6],
      ],
    )
    const failed = readHouse([...TWO, write('so', 8, { text: '' })])
    assert.deepEqual(failed.parts, state.parts)
  })

  it('2 部屋の家: 部屋にはサポートを 2 つ、サポートには detail を 1 つ。そろうまで仕上げに進めない', () => {
    const steps = FULL.slice(TWO.length)
    const needed = ['number', 'support', 'example', 'support', 'example']
    let records = [...TWO]
    for (const [i, record] of steps.entries()) {
      const state = readHouse(records)
      assert.equal(canFinish(state), false)
      assert.equal(phaseOf(state), 'cards')
      const next = nextNeeded(state)
      assert.equal(next?.card === 'support', needed[i] === 'support')
      // 部屋にすぐ置けるのはサポートだけ
      for (const card of ['example', 'who', 'number', 'so'] as const) {
        assert.ok(!canWrite(state, { card, target: 2, replaces: null }), card)
      }
      records = [...records, record]
    }
    const state = readHouse(records)
    assert.ok(canFinish(state))
    assert.equal(nextNeeded(state), null)
    assert.deepEqual(bodyTerms(state), ['TS S1 D1 S2 D2', 'TS S1 D1 S2 D2'])
    for (const card of ['support', 'own', 'example', 'who', 'number', 'so'] as const) {
      assert.deepEqual(placesFor(state, card), [], card)
    }
    assert.ok(isLit(state, 6))
    assert.ok(!isLit(state, 2))
    assert.ok(!canWrite(state, { card: 'example', target: 99, replaces: null }))
  })

  it('ワンルーム: 同じ場所に同じ種類は 1 回だけ。明かりの先には続けない', () => {
    const base = [size('one'), write('opinion', null), write('room', 1), write('why', 2)]
    const state = readHouse([...base, write('example', 3)])
    assert.ok(!placesFor(state, 'example').includes(3))
    assert.ok(placesFor(state, 'number').includes(4))
    assert.deepEqual(placesFor(state, 'support'), [])
    const lit = readHouse([...base, write('so', 3)])
    assert.ok(isLit(lit, 3))
    assert.ok(!placesFor(lit, 'example').includes(4))
  })

  it('前の決まりで部屋にすぐ置いた文は、サポートと detail に読み替える。文の順は変わらない', () => {
    // 部屋 1 にすぐ「だから何？」と例、部屋 2 はできたばかり（本番にあった家と同じ形）
    const old = [
      size('two'),
      write('opinion', null),
      write('why', 1),
      guess(2, 'Busy?'),
      write('so', 2),
      write('example', 2),
      write('why', 1),
      guess(6),
    ]
    const state = readHouse(old)
    assert.deepEqual(bodyTerms(state), ['TS S1 D1', 'TS'])
    assert.equal(state.parts.find((p) => p.id === 5)?.parent, 4)
    assert.ok(canWrite(state, { card: 'example', target: 4, replaces: 5 }))
    assert.deepEqual(placesFor(state, 'support'), [2, 6])
    assert.deepEqual(placesFor(state, 'own'), [2])
    const done = finish(old)
    assert.deepEqual(bodyTerms(done), ['TS S1 D1 S2 D2', 'TS S1 D1 S2 D2'])
    // どんな置き方でも、順が同じで、行き止まりにならない
    const random = seeded(11)
    for (let i = 0; i < 400; i++) {
      const records = [size('two'), write('opinion', null), write('why', 1), guess(2, 'Q?')]
      const direct: number[] = []
      const tree = new Map<number, number[]>()
      for (let n = 0; n < 1 + Math.floor(random() * 4); n++) {
        const cards = ['example', 'who', 'number', 'so', 'own'] as const
        const card = cards[Math.floor(random() * cards.length)] ?? 'so'
        const parent = random() < 0.4 ? direct[Math.floor(random() * direct.length)] : undefined
        const id = records.length
        if (parent === undefined) direct.push(id)
        else tree.set(parent, [...(tree.get(parent) ?? []), id])
        records.push(write(card, parent ?? 2))
      }
      const before = [2, ...direct.flatMap((id) => [id, ...(tree.get(id) ?? [])])]
      const essay = essayOf(readHouse(records)).find((p) => p[0]?.id === 2)
      assert.deepEqual(
        essay?.map((s) => s.id),
        before,
      )
      assert.ok(canFinish(finish(records)))
    }
  })

  it('反対の声は 1 回だけ。返事をするまで仕上げに進めない', () => {
    const records = [...FULL, write('but', 1)]
    const state = readHouse(records)
    assert.equal(canFinish(state), false)
    assert.deepEqual(placesFor(state, 'but'), [])
    assert.ok(dealHand(state).some((q) => q.card === 'answer' && q.target === 14))
    assert.equal(paragraphCount(state), 5)
    assert.ok(canFinish(readHouse([...records, write('answer', 14)])))
  })

  it('自分の質問は、予想を書いた理由に 1 回だけ。AI が直したらその文になる', () => {
    const state = readHouse(TWO)
    assert.deepEqual(placesFor(state, 'own'), [2])
    assert.equal(questionFor(state, { card: 'own', target: 2 }).en, 'How much?')
    const fixed = readHouse([...TWO, write('own', 2, { guess: 'How much is it?' })])
    assert.equal(fixed.parts.find((p) => p.id === 2)?.guess, 'How much is it?')
    assert.deepEqual(placesFor(fixed, 'own'), [])
  })

  it('AI の質問を先に使い、無ければ決まった文。元の文を書き直したら、その質問は消える', () => {
    const question = { card: 'so', target: 8, en: 'What can you buy?', ja: '何を買える？' } as const
    const records = [...TWO, write('support', 2, { questions: [question] })]
    const state = readHouse(records)
    assert.equal(questionFor(state, question).en, 'What can you buy?')
    assert.notEqual(questionFor(state, { card: 'so', target: 9 }).en, '')
    const rewritten = readHouse([...records, write('support', 6, { replaces: 8, text: 'New.' })])
    assert.equal(rewritten.parts.find((p) => p.id === 8)?.text, 'New.')
    assert.deepEqual(rewritten.questions, [])
  })

  it('答えた質問は、2 つ目のサポートでもう一度出さない', () => {
    const asked = { card: 'support', target: 2, en: 'What is good about it?', ja: '' } as const
    const base = [size('two'), write('opinion', null), write('why', 1, { questions: [asked] })]
    assert.equal(questionFor(readHouse(base), asked).en, asked.en)
    const next = readHouse([...base, guess(2), write('support', 2)])
    assert.notEqual(questionFor(next, asked).en, asked.en)
  })

  it('質問を作らせる所は 6 つまでで、足りないものを必ず含む', () => {
    const state = readHouse(TWO.slice(0, 5))
    for (let seed = 0; seed < 20; seed++) {
      const slots = slotsToAsk(state, seeded(seed))
      assert.equal(slots.length, 6)
      // 次の detail・2 つ目のサポート・次の部屋の質問は、いつも作らせる
      assert.ok(slots.some((s) => s.target === 4))
      assert.ok(slots.some((s) => s.card === 'support' && s.target === 2))
      assert.ok(slots.some((s) => s.card === 'why'))
      assert.equal(new Set(slots.map((s) => `${s.card}${s.target}`)).size, 6)
    }
  })

  it('「ほかの質問」では、できるだけ別のカードを出す', () => {
    const state = readHouse(TWO)
    const first = dealHand(state, [], seeded(5))
    const second = dealHand(state, first, seeded(6))
    const key = (q: HouseQuestion) => `${q.card}:${q.target}`
    assert.ok(second.every((q) => !first.map(key).includes(key(q))))
    assert.ok(hasOtherCards(state, first))
    // 部屋ができたばかりなら、サポート・次の部屋・反対の声の 3 枚で全部
    const fresh = readHouse(TWO.slice(0, 4))
    assert.ok(!hasOtherCards(fresh, dealHand(fresh)))
  })

  it('手札はパラグラフごとの箱に入り、家具の続きと新しい部屋が分かる', () => {
    const q = (card: HouseCard, target: number) => ({ card, target, en: '', ja: '' })
    const state = readHouse(TWO.slice(0, 5))
    const boxes = handBoxes(state, [q('but', 1), q('why', 1), q('support', 2), q('so', 4)])
    assert.deepEqual(
      boxes.map((b) => [b.head?.id ?? null, b.cards.map((c) => termOf(state, c.question))]),
      [
        [2, ['D1', 'S2']],
        [null, ['TS']],
        [null, ['']],
      ],
    )
    assert.equal(handCard(state, q('so', 4)).under?.id, 4)
    assert.equal(handCard(state, q('support', 2)).under, null)
    assert.equal(handCard(state, q('why', 1)).reason, 1)
    const fence = readHouse([...TWO, write('but', 1)])
    assert.equal(handBoxes(fence, [q('answer', 9)])[0]?.head?.id, 9)
  })

  it('ワンルームの理由は、同じパラグラフの箱に入る', () => {
    const state = readHouse([
      size('one'),
      write('opinion', null),
      write('room', 1),
      write('why', 2),
    ])
    const boxes = handBoxes(state, [
      { card: 'why', target: 2, en: '', ja: '' },
      { card: 'example', target: 3, en: '', ja: '' },
    ])
    assert.equal(boxes.length, 1)
    assert.equal(boxes[0]?.head?.card, 'room')
    assert.deepEqual(
      boxes[0]?.cards.map((c) => termOf(state, c.question)),
      ['D1', 'S2'],
    )
  })

  it('大きさは、書き始めたら 2 部屋 ⇔ 3 部屋だけ', () => {
    assert.ok(canResize(readHouse([size('one')]), 'three'))
    const two = readHouse(TWO)
    assert.ok(canResize(two, 'three'))
    assert.ok(!canResize(two, 'one'))
    const three = readHouse([...TWO, size('three'), write('why', 1)])
    assert.ok(!canResize(three, 'two'))
    assert.ok(!canResize(readHouse([size('one'), write('opinion', null)]), 'two'))
  })

  it('取り外せるのは、先に何も続いていないサポートと家具と明かりだけ', () => {
    const state = readHouse([...TWO, write('so', 8)])
    assert.ok(canRemove(state, 9))
    assert.ok(!canRemove(state, 8))
    assert.ok(canRemove(readHouse(TWO), 8))
    assert.ok(!canRemove(state, 4))
    assert.ok(!canRemove(state, 2))
    const removed = readHouse([...TWO, write('so', 8), { at, type: 'remove', target: 9 }])
    assert.deepEqual(removed.parts, readHouse(TWO).parts)
  })

  it('エッセイの並び: 序論 → 部屋ごと → 反対の声 → 結論（つながっている順）', () => {
    const { records } = {
      records: [
        ...FULL,
        write('but', 1),
        write('answer', 14),
        write('hook', null),
        write('thesis', null),
        write('conclusion', null),
      ],
    }
    const state = readHouse(records)
    const cards = essayOf(state).map((p) => p.map((s) => s.card))
    assert.deepEqual(cards, [
      ['hook', 'thesis'],
      ['why', 'support', 'example', 'support', 'who'],
      ['why', 'support', 'number', 'support', 'so'],
      ['but', 'answer'],
      ['conclusion'],
    ])
    assert.equal(cards.length, paragraphCount(state))
    // つなぎを整えた文は、数が合うときだけ使う。その後に書き直したら元に戻る
    const retell = (count: number): HouseRecord => ({
      at,
      type: 'retell',
      retell: {
        say: 'You think so.',
        rooms: [],
        sentences: Array.from({ length: count }, (_, i) => `S${i}`),
        notes: [],
      },
    })
    assert.equal(essayOf(readHouse([...records, retell(15)]))[4]?.[0]?.text, 'S14')
    assert.equal(essayOf(readHouse([...records, retell(3)]))[0]?.[0]?.text, 'hook text.')
    const changed = readHouse([...records, retell(15), write('hook', null, { replaces: 16 })])
    assert.equal(changed.retell, null)
  })

  it('ワンルームは、部屋の文とコーナーで本論 1 パラグラフ', () => {
    const { state } = build('one', seeded(9), false)
    const essay = essayOf(state)
    assert.equal(essay.length, 3)
    assert.deepEqual(
      essay[1]?.slice(0, 2).map((s) => s.role),
      ['topic', 'reason'],
    )
  })

  it('引っ越した後は何も書けない', () => {
    const state = readHouse([...TWO, { at, type: 'move-in' }])
    assert.equal(phaseOf(state), 'done')
    assert.ok(!canWrite(state, { card: 'opinion', target: null, replaces: 1 }))
    assert.ok(!canRemove(state, 8))
    assert.ok(!canResize(state, 'three'))
  })
})

describe('お題と記録', () => {
  it('待っている住人が 3 人以下なら補充する。始めた家と自分のお題は数えない', () => {
    const waiting: Pick<House, 'source' | 'records' | 'writtenAt'> = {
      source: 'ai',
      records: [],
      writtenAt: null,
    }
    assert.ok(needsHouseTopics([waiting, waiting, waiting]))
    assert.ok(!needsHouseTopics([waiting, waiting, waiting, waiting]))
    assert.ok(needsHouseTopics([waiting, waiting, waiting, { ...waiting, source: 'own' }]))
  })

  it('語数は、自分で書いた文だけを数える', () => {
    assert.equal(wordsWritten([{ records: TWO }]), 12)
  })

  it('形の違うものは読まない', () => {
    assert.deepEqual(parseHouseRecords(JSON.stringify(TWO)), TWO)
    assert.equal(parseHouseRecords('[{"type":"write"}]'), null)
    assert.equal(parseHouseRecords('{}'), null)
    assert.deepEqual(parseHouseTopic('{"question":"Q","ja":"","resident":"emma"}'), {
      question: 'Q',
      ja: '',
      resident: 'emma',
    })
    assert.equal(parseHouseTopic('{"question":"Q","ja":"","resident":"x"}'), null)
  })
})
