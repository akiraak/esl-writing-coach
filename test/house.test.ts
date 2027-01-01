import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  canDropGuess,
  canFinish,
  canRemove,
  canResize,
  canWrite,
  contentsOf,
  essayOf,
  guessTarget,
  HOUSE_SIZES,
  type House,
  type HouseCard,
  type HouseQuestion,
  type HouseRecord,
  type HouseSize,
  type HouseState,
  handCard,
  isLit,
  needsHouseTopics,
  nextFinishing,
  nextNeeded,
  nextPlace,
  type Place,
  paragraphCount,
  parseHouseRecords,
  parseHouseTopic,
  partSlot,
  phaseOf,
  placeOf,
  placesFor,
  placesOf,
  questionFor,
  readHouse,
  reasonsOf,
  roomHand,
  roomTerms,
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
  let place: Place | null = null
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
      checkHands(records, state)
      const open = placesOf(state).filter((x) => roomHand(state, x).cards.length > 0)
      if (canFinish(state) && (!greedy || open.length === 0)) put('hook', null)
      else {
        assert.ok(open.length > 0, `${value}: 行き止まり`)
        // 最短では、いつも開いている部屋で足りないものだけを置く。`greedy` では部屋もカードも選び直す
        place = nextPlace(state, place)
        const needed = nextNeeded(state)
        assert.equal(place === null, needed === null)
        if (greedy) {
          if (place === null || random() < 0.4) {
            place = open[Math.floor(random() * open.length)] ?? 'other'
          }
          const { cards } = roomHand(state, place, Math.floor(random() * 4))
          const card = cards[Math.floor(random() * cards.length)]
          put(card?.card ?? 'why', card?.target ?? null)
        } else put(needed?.card ?? 'why', needed?.target ?? null)
      }
    } else if (phase === 'finishing') put(nextFinishing(state) ?? 'hook', null)
    else break
  }
  assert.equal(phaseOf(state), 'retell')
  return { records, state }
}
/** どの部屋の手札も、答えがその部屋のパラグラフに入り、足りないものを埋めるカードを含むか。 */
function checkHands(records: HouseRecord[], state: HouseState) {
  const reasons = reasonsOf(state)
  for (const place of placesOf(state)) {
    for (const turn of [0, 1, 2]) {
      const { cards, more } = roomHand(state, place, turn)
      assert.equal(new Set(cards.map((q) => q.card)).size, cards.length)
      assert.ok(cards.filter((q) => q.card !== 'own').length <= 3)
      if (more) assert.ok(cards.length >= 3)
      for (const q of cards) {
        assert.ok(canWrite(state, { card: q.card, target: q.target, replaces: null }))
        assert.equal(placeOf(state, q), place)
        const after = readHouse([...records, write(q.card, q.target)])
        if (typeof place === 'number') {
          const reason = reasonsOf(after)[place]
          assert.ok(reason !== undefined)
          const ids = [reason.id, ...contentsOf(after, reason.id).map((p) => p.id)]
          assert.ok(ids.includes(records.length), `${q.card} → ${place}`)
          if (reasons[place] !== undefined) assert.equal(reason.id, reasons[place]?.id)
        } else
          assert.ok(after.parts.at(-1)?.card === 'but' || after.parts.at(-1)?.card === 'answer')
      }
      // 部屋に足りないものがあれば、どれかのカードがその 1 つを埋める
      if (typeof place !== 'number') continue
      const left = roomTerms(state, place).filter((t) => !t.done)
      if (left.length > 0) {
        assert.ok(cards.some((q) => left.some((t) => t.term === termOf(state, q))))
      }
    }
  }
  const next = nextPlace(state, null)
  if (next !== null) assert.ok(roomHand(state, next).cards.length > 0)
}
/** 本論のパラグラフごとの札（`TS1 S1 D1 S2 D2`）。 */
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
        else
          assert.deepEqual(
            terms,
            Array.from({ length: SIZE_RULE[value].reasons }, (_, i) => `TS${i + 1} S1 D1 S2 D2`),
          )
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
    assert.deepEqual(bodyTerms(state), ['TS1 S1 D1 S2 D2', 'TS2 S1 D1 S2 D2'])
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
    assert.deepEqual(bodyTerms(state), ['TS1 S1 D1', 'TS2'])
    assert.equal(state.parts.find((p) => p.id === 5)?.parent, 4)
    assert.ok(canWrite(state, { card: 'example', target: 4, replaces: 5 }))
    assert.deepEqual(placesFor(state, 'support'), [2, 6])
    assert.deepEqual(placesFor(state, 'own'), [2])
    const done = finish(old)
    assert.deepEqual(bodyTerms(done), ['TS1 S1 D1 S2 D2', 'TS2 S1 D1 S2 D2'])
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
    assert.equal(nextPlace(state, null), 'other')
    assert.deepEqual(
      roomHand(state, 'other').cards.map((q) => [q.card, q.target]),
      [['answer', 14]],
    )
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

  it('自分の質問は、答える前なら消せる。消すと飛ばしたのと同じになる', () => {
    const state = readHouse(TWO)
    assert.ok(canDropGuess(state, 2))
    // 飛ばした部屋・部屋でないもの・もう答えた質問・引っ越した後
    assert.ok(!canDropGuess(state, 6))
    assert.ok(!canDropGuess(state, 4))
    assert.ok(!canDropGuess(readHouse([...TWO, write('own', 2)]), 2))
    assert.ok(!canDropGuess(readHouse([...TWO, { at, type: 'move-in' }]), 2))
    const dropped = readHouse([...TWO, guess(2)])
    assert.deepEqual(placesFor(dropped, 'own'), [])
    assert.ok(!canDropGuess(dropped, 2))
    assert.equal(phaseOf(dropped), 'cards')
    assert.deepEqual(
      dropped.parts.map((p) => p.text),
      state.parts.map((p) => p.text),
    )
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

  it('質問は、次に開く部屋の分を先に作らせる', () => {
    // 部屋 2 のサポート（8）を書いたところ。部屋 1 にも S2 が足りないが、部屋 2 の分が先
    const state = readHouse(TWO)
    for (let seed = 0; seed < 20; seed++) {
      const slots = slotsToAsk(state, seeded(seed))
      const here = slots.filter((s) => placeOf(state, s) === 1)
      assert.equal(here.length, 5)
      assert.deepEqual(slots.slice(0, 5), here)
    }
  })

  it('手札は選んだ部屋のカードだけ: detail 2 枚 + 次のサポート。「ほかの質問」は detail を入れ替える', () => {
    const cards = (state: HouseState, place: Place, turn = 0) =>
      roomHand(state, place, turn).cards.map((q) => `${termOf(state, q)} ${q.card}`)
    const state = readHouse(TWO)
    assert.deepEqual(placesOf(state), [0, 1, 'other'])
    // 部屋 1 は S1 D1 まで: サポートと自分の質問だけ
    assert.deepEqual(cards(state, 0), ['S2 support', 'S2 own'])
    assert.deepEqual(cards(state, 1), ['D1 example', 'D1 who', 'S2 support'])
    assert.deepEqual(cards(state, 1, 1), ['D1 number', 'D1 so', 'S2 support'])
    assert.deepEqual(cards(state, 1, 2), cards(state, 1))
    assert.ok(roomHand(state, 1).more)
    assert.ok(!roomHand(state, 0).more)
    assert.deepEqual(cards(state, 'other'), [' but'])
    assert.equal(handCard(state, questionFor(state, { card: 'so', target: 8 })).under?.id, 8)
    // 次にできる部屋は「なぜ？」の 1 枚だけ
    const early = readHouse(TWO.slice(0, 5))
    assert.deepEqual(cards(early, 1), ['TS2 why'])
    // AI が文に合わせて作った質問は先に出す
    const made = { card: 'so', target: 8, en: 'What can you buy?', ja: '' } as const
    const asked = readHouse([...TWO, write('number', 8), { at, type: 'remove', target: 9 }])
    asked.questions.push(made)
    assert.deepEqual(cards(asked, 1), ['D1 so', 'D1 example', 'S2 support'])
  })

  it('detail の無いサポートが 2 つあれば、先のサポートから埋める', () => {
    const state = readHouse([...TWO.slice(0, 5), write('support', 2)])
    assert.deepEqual(
      roomHand(state, 0).cards.map((q) => q.target),
      [4, 4, 4],
    )
  })

  it('部屋は足りないものがある間は動かず、そろったら次に要る部屋へ', () => {
    const state = readHouse(TWO)
    assert.equal(nextPlace(state, null), 1)
    // 部屋 1 を自分で選んだら、S2 と D2 がそろうまで部屋 1
    assert.equal(nextPlace(state, 0), 0)
    const half = readHouse([...TWO, write('support', 2)])
    assert.equal(nextPlace(half, 0), 0)
    const full = readHouse([...TWO, write('support', 2), write('who', 9)])
    assert.equal(nextPlace(full, 0), 1)
    assert.deepEqual(
      roomTerms(full, 0).map((t) => t.done),
      [true, true, true, true, true],
    )
    assert.equal(nextPlace(readHouse(FULL), 0), null)
    assert.equal(nextPlace(readHouse(FULL), 'other'), null)
  })

  it('ワンルームは、コーナーを部屋と同じように選ぶ', () => {
    const base = [size('one'), write('opinion', null), write('room', 1), write('why', 2)]
    const state = readHouse(base)
    assert.deepEqual(placesOf(state), [0, 1, 'other'])
    assert.deepEqual(
      roomTerms(state, 0).map((t) => [t.term, t.done]),
      [
        ['S1', true],
        ['D1', false],
      ],
    )
    assert.deepEqual(
      roomHand(state, 1).cards.map((q) => [q.card, termOf(state, q)]),
      [['why', 'S2']],
    )
    assert.equal(nextPlace(readHouse([...base, write('example', 3)]), 0), 1)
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

  it('完成した家は、もう一度開けると直せる。直さなければ言い返しも残る', () => {
    const { records, state } = build('two', seeded(3), false)
    const retell: HouseRecord = {
      at,
      type: 'retell',
      retell: { say: 'I see.', rooms: [], sentences: [], notes: [] },
    }
    const moved = [...records, retell, { at, type: 'move-in' } as const]
    assert.equal(phaseOf(readHouse(moved)), 'done')
    const open = [...moved, { at, type: 'reopen' } as const]
    const again = readHouse(open)
    assert.equal(phaseOf(again), 'retell')
    assert.equal(again.retell?.say, 'I see.')
    assert.deepEqual(parseHouseRecords(JSON.stringify(open)), open)
    // どの文も書き直せる。書き直したら、もう一度読んでもらう
    for (const part of state.parts) {
      const writing = { card: part.card, target: part.parent, replaces: part.id }
      assert.ok(canWrite(again, writing), part.card)
    }
    const fixed = readHouse([...open, write('conclusion', null, { replaces: records.length - 1 })])
    assert.equal(fixed.retell, null)
    assert.equal(phaseOf(fixed), 'retell')
  })

  it('仕上げの文の札。主張は部屋の TS と分ける', () => {
    for (const value of ['one', 'two'] as const) {
      const { state } = build(value, seeded(3), false)
      const terms = (['hook', 'thesis', 'conclusion'] as const).map((card) =>
        termOf(state, { card, target: null }),
      )
      assert.deepEqual(terms, ['Hook', 'Thesis', 'CS'])
    }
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
