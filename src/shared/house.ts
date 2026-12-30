import { countWords } from './counting.js'
import type { Role } from './outline-roles.js'

/**
 * エッセイの街の決まり（`docs/plans/archive/essay-town.md`）。住人の質問カードに 1 文ずつ答えて、家（エッセイ）を建てる。
 *
 * - 保存するのは**足すだけの記録**（`HouseRecord` の並び）。今の家の形は、記録を頭から読む `readHouse` で作る
 * - 家の部分の id は、それを建てた記録の番号（並びの中の位置）。書き直しても変わらない
 * - 純関数だけ。サーバ（決まりの確認）とブラウザ（カード・絵）の両方で使う
 */

export const HOUSE_SIZES = ['one', 'two', 'three'] as const
export type HouseSize = (typeof HOUSE_SIZES)[number]

/** 大きさごとの決まり。`cap` は 1 つの理由（部屋・コーナー）に入る家具と明かりの数。 */
export const SIZE_RULE: Readonly<
  Record<HouseSize, { min: number; max: number; cap: number; paragraphs: number }>
> = {
  one: { min: 2, max: 3, cap: 2, paragraphs: 3 },
  two: { min: 2, max: 2, cap: 4, paragraphs: 4 },
  three: { min: 3, max: 3, cap: 4, paragraphs: 5 },
}

/** 書く文の種類。`room` はワンルームの部屋の文（TS）、`own` は自分で予想した質問の答え。 */
export const HOUSE_CARDS = [
  'opinion',
  'room',
  'why',
  'example',
  'who',
  'number',
  'own',
  'so',
  'but',
  'answer',
  'hook',
  'thesis',
  'conclusion',
] as const
export type HouseCard = (typeof HOUSE_CARDS)[number]

/** 質問カードとして選ぶもの（ほかは順番が決まっている）。 */
const QUESTION_CARDS = ['why', 'example', 'who', 'number', 'so', 'but', 'answer'] as const
const FURNITURE: readonly HouseCard[] = ['example', 'who', 'number', 'own']
const FINISHING = ['hook', 'thesis', 'conclusion'] as const

/** 家具の絵（AI が中身に合わせて選ぶ。合うものが無ければ `frame`）。 */
export const HOUSE_ITEMS = [
  'pot',
  'cup',
  'piggy',
  'clock',
  'calendar',
  'bed',
  'sofa',
  'tv',
  'computer',
  'phone',
  'books',
  'globe',
  'suitcase',
  'bicycle',
  'ball',
  'scale',
  'plant',
  'dog',
  'guitar',
  'gift',
  'blocks',
  'washer',
  'person',
  'frame',
] as const
export type HouseItem = (typeof HOUSE_ITEMS)[number]

export const RESIDENTS = ['emma', 'leo', 'rosa', 'ken', 'mia', 'omar', 'yuki', 'sam'] as const
export type Resident = (typeof RESIDENTS)[number]

/** 住人の名前と暮らしの事情（`cares` は AI に渡す手がかりで、画面には出さない）。 */
export const RESIDENT_INFO: Readonly<
  Record<Resident, { name: string; life: { en: string; ja: string }; cares: string }>
> = {
  emma: {
    name: 'Emma',
    life: { en: 'A busy office worker', ja: '毎日いそがしい会社員' },
    cares: '時間・手間',
  },
  leo: {
    name: 'Leo',
    life: { en: 'A student with little money', ja: 'お金に余裕のない大学生' },
    cares: '値段',
  },
  rosa: {
    name: 'Rosa',
    life: { en: 'Retired and living alone', ja: '1 人で暮らす、退職した人' },
    cares: '健康・人とのつながり',
  },
  ken: {
    name: 'Ken',
    life: { en: 'A father of two small children', ja: '小さい子が 2 人いる父親' },
    cares: '家族・安全',
  },
  mia: {
    name: 'Mia',
    life: { en: 'New to this country', ja: 'この国に来たばかりの人' },
    cares: '分かりやすさ・慣れやすさ',
  },
  omar: {
    name: 'Omar',
    life: { en: 'The owner of a small shop', ja: '小さな店の店主' },
    cares: 'お金・仕事',
  },
  yuki: {
    name: 'Yuki',
    life: { en: 'A high school student thinking about the future', ja: '進路に悩む高校生' },
    cares: '将来・友だち',
  },
  sam: {
    name: 'Sam',
    life: { en: 'A nurse who works at night', ja: '夜に働く看護師' },
    cares: '生活のリズム・体力',
  },
}

export interface HouseTopic {
  /** 「どちらが良いか」「賛成か反対か」の問い（英語。自分のお題は日本語のこともある）。 */
  question: string
  /** 日本語訳（自分のお題では空）。 */
  ja: string
  resident: Resident
}

/** 質問カードを置く所（種類と、続きになる部分の id）。 */
export interface HouseSlot {
  card: HouseCard
  target: number
}

export interface HouseQuestion extends HouseSlot {
  en: string
  ja: string
}

/** 1 文への AI の返事。 */
export interface HouseReply {
  /** 直した英文。意味が取れない・答えになっていないときは空（何も建たない）。 */
  text: string
  say: string
  understood: string[]
  comment: string
  tips: string[]
  /** 全部日本語だったときの、使う英単語。 */
  words: { en: string; ja: string }[]
  item: HouseItem
  /** 予想の質問を直した英文（無ければ空）。 */
  guess: string
}

/** 言い返しと、つなぎを整えたエッセイ。 */
export interface HouseRetell {
  say: string
  /** 部屋（コーナー）ごとに、心に残ったこと。 */
  rooms: { id: number; ja: string }[]
  /** つなぎを整えた文（`essayOf` の文の順）。整えられなかったときは空。 */
  sentences: string[]
  notes: string[]
}

/** 家に書いた 1 文（まだ返事をもらっていないもの・返事が付いたもの）。 */
export interface HouseWriting {
  card: HouseCard
  /** 続きになる部分の id（看板・玄関・屋根は null）。 */
  target: number | null
  /** 書き直すときの、その部分の id。新しく書くなら null。 */
  replaces: number | null
  text: string
}

export type HouseRecord = { at: string } & (
  | { type: 'size'; size: HouseSize }
  | (HouseWriting & {
      type: 'write'
      question: string
      reply: HouseReply
      questions: HouseQuestion[]
    })
  /** 次の質問の予想（`text` が空なら飛ばした）。 */
  | { type: 'guess'; target: number; text: string }
  | { type: 'remove'; target: number }
  | { type: 'retell'; retell: HouseRetell }
  | { type: 'move-in' }
)

export interface HousePart {
  id: number
  card: HouseCard
  parent: number | null
  /** 直した英文。 */
  text: string
  /** 書いたとおりの文。 */
  written: string
  item: HouseItem
  /** 次の質問の予想（理由だけ。null = まだ聞いていない、空 = 飛ばした）。 */
  guess: string | null
  /** 予想の質問を AI が直したか。 */
  guessFixed: boolean
}

export interface HouseState {
  size: HouseSize | null
  parts: HousePart[]
  /** AI が作った質問（置く所ごとに新しいもの）。 */
  questions: HouseQuestion[]
  /** 住人が分かったこと（最新）と、その前のもの（増えた分を光らせる）。 */
  understood: string[]
  understoodBefore: string[]
  /** 言い返し。もらった後に家が変わったら null に戻る。 */
  retell: HouseRetell | null
  movedIn: boolean
}

export function partOf(state: HouseState, id: number | null): HousePart | undefined {
  return state.parts.find((p) => p.id === id)
}

function only(state: HouseState, card: HouseCard): HousePart | undefined {
  return state.parts.find((p) => p.card === card)
}

/** 部屋（ワンルームではコーナー）= 理由。 */
export function reasonsOf(state: HouseState): HousePart[] {
  return state.parts.filter((p) => p.card === 'why')
}

/** その部分の続き（建てた順）。 */
function childrenOf(state: HouseState, id: number): HousePart[] {
  return state.parts.filter((p) => p.parent === id)
}

/** 部屋に入っている家具と明かりを、つながっている順に。 */
export function contentsOf(state: HouseState, reason: number): HousePart[] {
  return childrenOf(state, reason).flatMap((p) => [p, ...contentsOf(state, p.id)])
}

/** 部屋（コーナー）に明かりがついているか。 */
export function isLit(state: HouseState, reason: number): boolean {
  return contentsOf(state, reason).some((p) => p.card === 'so')
}

export function readHouse(records: readonly HouseRecord[]): HouseState {
  const state: HouseState = {
    size: null,
    parts: [],
    questions: [],
    understood: [],
    understoodBefore: [],
    retell: null,
    movedIn: false,
  }
  for (const [id, record] of records.entries()) {
    if (record.type === 'size') state.size = record.size
    else if (record.type === 'move-in') state.movedIn = true
    else if (record.type === 'retell') state.retell = record.retell
    else if (record.type === 'guess') {
      const part = partOf(state, record.target)
      if (part !== undefined) part.guess = record.text
    } else if (record.type === 'remove') {
      state.parts = state.parts.filter((p) => p.id !== record.target)
      state.questions = state.questions.filter((q) => q.target !== record.target)
      state.retell = null
    } else applyWriting(state, id, record)
  }
  return state
}

function applyWriting(
  state: HouseState,
  id: number,
  record: Extract<HouseRecord, { type: 'write' }>,
): void {
  const { reply } = record
  if (reply.guess !== '') {
    const guessed = openGuess(state)
    if (guessed !== undefined) {
      guessed.guess = reply.guess
      guessed.guessFixed = true
    }
  }
  // 文にならなかったものは建たない（質問も前のまま）
  if (reply.text === '') return
  const fields = { text: reply.text, written: record.text, item: reply.item }
  const old = partOf(state, record.replaces)
  if (old !== undefined) {
    Object.assign(old, fields)
    // 前の文に向けた質問は、もう合わないことがある
    state.questions = state.questions.filter((q) => q.target !== old.id)
  } else {
    state.parts.push({
      id,
      card: record.card,
      parent: record.target,
      ...fields,
      guess: null,
      guessFixed: false,
    })
  }
  const same = (a: HouseSlot, b: HouseSlot) => a.card === b.card && a.target === b.target
  state.questions = [
    ...state.questions.filter((q) => !record.questions.some((x) => same(x, q))),
    ...record.questions,
  ]
  state.understoodBefore = state.understood
  state.understood = reply.understood
  state.retell = null
}

/** AI にまだ直してもらっていない予想の質問（次の返事に付ける）。 */
export function openGuess(state: HouseState): HousePart | undefined {
  return state.parts.findLast((p) => p.guess !== null && p.guess !== '' && !p.guessFixed)
}

/** 予想を聞く部屋（できたばかりで、まだ聞いていない理由）。 */
export function guessTarget(state: HouseState): HousePart | undefined {
  return reasonsOf(state).find((p) => p.guess === null)
}

/** そのカードを置ける部分の id。 */
export function placesFor(state: HouseState, card: HouseCard): number[] {
  if (state.size === null) return []
  const rule = SIZE_RULE[state.size]
  const reasons = reasonsOf(state)
  const has = (id: number, c: HouseCard) => childrenOf(state, id).some((p) => p.card === c)
  const root = only(state, 'opinion')
  if (root === undefined) return []
  if (card === 'why') {
    const base = state.size === 'one' ? only(state, 'room') : root
    return base !== undefined && reasons.length < rule.max ? [base.id] : []
  }
  if (card === 'but') {
    return reasons.length > 0 && only(state, 'but') === undefined ? [root.id] : []
  }
  if (card === 'answer') {
    const but = only(state, 'but')
    return but === undefined || has(but.id, 'answer') ? [] : [but.id]
  }
  const open = reasons.filter((r) => contentsOf(state, r.id).length < rule.cap)
  if (card === 'own') {
    return open.filter((r) => (r.guess ?? '') !== '' && !has(r.id, 'own')).map((r) => r.id)
  }
  if (card !== 'so' && !FURNITURE.includes(card)) return []
  return open.flatMap((r) => {
    const direct = childrenOf(state, r.id).filter((p) => FURNITURE.includes(p.card))
    return [r, ...direct.filter((p) => p.card !== card)]
      .filter((p) => !has(p.id, card))
      .map((p) => p.id)
  })
}

/** 仕上げ（玄関と屋根）に進めるか。 */
export function canFinish(state: HouseState): boolean {
  if (state.size === null) return false
  const reasons = reasonsOf(state)
  return (
    reasons.length >= SIZE_RULE[state.size].min &&
    reasons.every((r) => childrenOf(state, r.id).length > 0) &&
    placesFor(state, 'answer').length === 0
  )
}

/** 足りないものを埋めるカード（返事 → 空の部屋の家具 → 次の部屋）。無ければ空。 */
function neededSlots(state: HouseState): HouseSlot[] {
  const slots = (card: HouseCard) => placesFor(state, card).map((target) => ({ card, target }))
  const answer = slots('answer')
  if (answer.length > 0) return answer
  const empty = reasonsOf(state).filter((r) => childrenOf(state, r.id).length === 0)
  if (empty.length > 0) {
    return empty.flatMap(({ id: target }) =>
      (['example', 'who', 'number'] as const).map((card) => ({ card, target })),
    )
  }
  if (state.size === null || reasonsOf(state).length >= SIZE_RULE[state.size].min) return []
  return slots('why')
}

const slotKey = (slot: HouseSlot) => `${slot.card}:${slot.target}`

function shuffle<T>(list: readonly T[], random: () => number): T[] {
  return list
    .map((value) => ({ value, order: random() }))
    .sort((a, b) => a.order - b.order)
    .map(({ value }) => value)
}

/** 今置ける所を、足りないもの → 種類が重ならないもの → 残りの順に並べる。 */
function rankedSlots(state: HouseState, random: () => number): HouseSlot[] {
  const needed = shuffle(neededSlots(state), random).slice(0, 1)
  const all = shuffle(
    QUESTION_CARDS.flatMap((card) => placesFor(state, card).map((target) => ({ card, target }))),
    random,
  )
  const seen = new Set<string>(needed.map(slotKey))
  const cards = new Set<HouseCard>(needed.map((s) => s.card))
  const first: HouseSlot[] = []
  const rest: HouseSlot[] = []
  for (const slot of all) {
    if (seen.has(slotKey(slot))) continue
    seen.add(slotKey(slot))
    if (cards.has(slot.card)) rest.push(slot)
    else {
      cards.add(slot.card)
      first.push(slot)
    }
  }
  return [...needed, ...first, ...rest]
}

/** 1 回の返事で AI に作らせる質問の数。 */
export const QUESTIONS_PER_REPLY = 6
export const HAND_SIZE = 3

/** 次の返事で AI に質問を作らせる所。 */
export function slotsToAsk(state: HouseState, random: () => number = Math.random): HouseSlot[] {
  return rankedSlots(state, random).slice(0, QUESTIONS_PER_REPLY)
}

/**
 * 出すカード（3 枚まで。種類は重ねない）。足りないものがあれば 1 枚はそれにする。
 * `previous` は「ほかの質問」を押す前のカード（できるだけ別のものを出す）。
 */
export function dealHand(
  state: HouseState,
  previous: readonly HouseSlot[] = [],
  random: () => number = Math.random,
): HouseQuestion[] {
  const before = new Set(previous.map(slotKey))
  const written = new Set(state.questions.map(slotKey))
  // 前に出していないもの・AI が文に合わせて作った質問のあるものを先にする
  const score = (slot: HouseSlot) =>
    (before.has(slotKey(slot)) ? 2 : 0) + (written.has(slotKey(slot)) ? 0 : 1)
  const byScore = (slots: readonly HouseSlot[]) =>
    shuffle(slots, random).sort((a, b) => score(a) - score(b))
  const hand = byScore(neededSlots(state)).slice(0, 1)
  for (const slot of byScore(rankedSlots(state, random))) {
    if (hand.length >= HAND_SIZE) break
    if (!hand.some((s) => s.card === slot.card)) hand.push(slot)
  }
  return shuffle(hand, random).map((slot) => questionFor(state, slot))
}

/** 手札の 1 枚と、答えの文が入る所。 */
export interface HandCard {
  question: HouseQuestion
  /** 何番目の理由（部屋・コーナー）に入るか。0 から。反対の声と返事は null。 */
  reason: number | null
  /** 続きになる家具（理由のすぐ下に入るなら null）。 */
  under: HousePart | null
}

/** 手札の箱。1 つの箱 = 1 つのパラグラフ。 */
export interface HandBox {
  /** そのパラグラフの始まりの文。null なら、答えると新しいパラグラフができる。 */
  head: HousePart | null
  cards: HandCard[]
}

/** そのカードに答えた文が、どこに入るか。 */
export function handCard(state: HouseState, question: HouseQuestion): HandCard {
  const { card, target } = question
  if (card === 'but' || card === 'answer') return { question, reason: null, under: null }
  const reasons = reasonsOf(state)
  if (card === 'why') return { question, reason: reasons.length, under: null }
  const reason = reasons.findIndex(
    (r) => r.id === target || contentsOf(state, r.id).some((p) => p.id === target),
  )
  const under = reasons[reason]?.id === target ? null : (partOf(state, target) ?? null)
  return { question, reason, under }
}

/** 手札をパラグラフごとの箱に分け、エッセイの順（入る所の順）に並べる。 */
export function handBoxes(state: HouseState, questions: readonly HouseQuestion[]): HandBox[] {
  const reasons = reasonsOf(state)
  // 答えの文は、続きになる文と、その下にもうある文のすぐ後ろに入る
  const placeOf = ({ question, reason }: HandCard): number => {
    const { target } = question
    const root = reason === null ? undefined : reasons[reason]
    if (root === undefined) return 0
    const contents = contentsOf(state, root.id)
    if (target === root.id) return contents.length
    return contents.findIndex((p) => p.id === target) + contentsOf(state, target).length
  }
  const cards = questions
    .map((question) => handCard(state, question))
    .sort(
      (a, b) =>
        (a.reason ?? reasons.length + 1) - (b.reason ?? reasons.length + 1) ||
        placeOf(a) - placeOf(b),
    )
  const boxes: HandBox[] = []
  for (const card of cards) {
    const { reason, question } = card
    const head =
      question.card === 'but'
        ? undefined
        : reason === null
          ? only(state, 'but')
          : state.size === 'one'
            ? only(state, 'room')
            : reasons[reason]
    const box = head === undefined ? undefined : boxes.find((b) => b.head?.id === head.id)
    if (box === undefined) boxes.push({ head: head ?? null, cards: [card] })
    else box.cards.push(card)
  }
  return boxes
}

/** 決まった質問の文（AI の質問が無いとき・順番の決まっている文の指示）。 */
const DEFAULT_QUESTION: Readonly<Record<HouseCard, { en: string; ja: string }>> = {
  opinion: { en: 'What do you think?', ja: 'あなたはどう思う？' },
  room: {
    en: 'How many good points will you talk about?',
    ja: '本論で何を話すかを、まとめて 1 文で。',
  },
  why: { en: 'Why do you think so?', ja: 'どうしてそう思うの？' },
  example: { en: 'Can you give me an example?', ja: 'たとえば？' },
  who: { en: 'Do you know anyone like that?', ja: '身近にそういう人はいる？' },
  number: { en: 'How much, or how many?', ja: 'どのくらい？数で教えて。' },
  own: { en: 'Answer your own question.', ja: '自分の質問に答えよう。' },
  so: { en: 'So what happens after that?', ja: 'それで、どうなるの？' },
  but: { en: 'What would other people say against it?', ja: '反対の人は何と言うと思う？' },
  answer: { en: 'What is your answer to them?', ja: 'その人に、どう言い返す？' },
  hook: {
    en: 'How will you start? Get my attention.',
    ja: '読みたくなる書き出しを 1 文。',
  },
  thesis: {
    en: 'What is your main point? Give your reasons too.',
    ja: '主張と理由を 1 文にまとめよう。',
  },
  conclusion: {
    en: 'What do you want me to remember?',
    ja: '主張を別の言葉で言い直して、しめくくろう。',
  },
}

export function questionFor(state: HouseState, slot: HouseSlot): HouseQuestion {
  if (slot.card === 'own') {
    const guess = partOf(state, slot.target)?.guess ?? ''
    if (guess !== '') return { ...slot, en: guess, ja: '' }
  }
  const made = state.questions.find((q) => q.card === slot.card && q.target === slot.target)
  return made ?? { ...slot, ...DEFAULT_QUESTION[slot.card] }
}

/** 順番の決まっている文（意見・部屋の文・仕上げ）の質問。 */
export function fixedQuestion(card: HouseCard): { en: string; ja: string } {
  return DEFAULT_QUESTION[card]
}

/** 今どこか。`cards` のとき、`canFinish` なら仕上げにも進める。 */
export type HousePhase =
  | 'size'
  | 'opinion'
  | 'room'
  | 'guess'
  | 'cards'
  | 'finishing'
  | 'retell'
  | 'done'

export function phaseOf(state: HouseState): HousePhase {
  if (state.movedIn) return 'done'
  if (state.size === null) return 'size'
  if (only(state, 'opinion') === undefined) return 'opinion'
  if (state.size === 'one' && only(state, 'room') === undefined) return 'room'
  if (guessTarget(state) !== undefined) return 'guess'
  if (!canFinish(state)) return 'cards'
  const next = nextFinishing(state)
  if (next === null) return 'retell'
  return next === 'hook' ? 'cards' : 'finishing'
}

/** 仕上げで次に書く文（書き出し → 主張 → 結論）。全部書いたら null。 */
export function nextFinishing(state: HouseState): (typeof FINISHING)[number] | null {
  return FINISHING.find((card) => only(state, card) === undefined) ?? null
}

/** その文を書いてよいか（サーバでも確かめる）。 */
export function canWrite(state: HouseState, writing: Omit<HouseWriting, 'text'>): boolean {
  const { card, target, replaces } = writing
  if (state.movedIn || state.size === null) return false
  if (replaces !== null) {
    const part = partOf(state, replaces)
    return part !== undefined && part.card === card && part.parent === target
  }
  const opinion = only(state, 'opinion')
  if (card === 'opinion') return opinion === undefined && target === null
  if (opinion === undefined) return false
  if (card === 'room') {
    return state.size === 'one' && only(state, 'room') === undefined && target === opinion.id
  }
  if ((FINISHING as readonly HouseCard[]).includes(card)) {
    return target === null && canFinish(state) && nextFinishing(state) === card
  }
  return target !== null && placesFor(state, card).includes(target)
}

/** 取り外せるか（先に何も続いていない家具・明かりだけ。引っ越しの前まで）。 */
export function canRemove(state: HouseState, id: number): boolean {
  const part = partOf(state, id)
  if (part === undefined || state.movedIn) return false
  return (FURNITURE.includes(part.card) || part.card === 'so') && childrenOf(state, id).length === 0
}

/** その大きさにできるか。はじめはどれでも。書き始めたら 2 部屋 ⇔ 3 部屋だけ。 */
export function canResize(state: HouseState, size: HouseSize): boolean {
  if (state.movedIn) return false
  if (state.size === null || state.size === size || state.parts.length === 0) return true
  if (state.size === 'one' || size === 'one') return false
  return reasonsOf(state).length <= SIZE_RULE[size].max
}

/** できあがりのパラグラフの数（塀があれば 1 つ増える）。 */
export function paragraphCount(state: HouseState): number {
  if (state.size === null) return 0
  return SIZE_RULE[state.size].paragraphs + (only(state, 'but') === undefined ? 0 : 1)
}

/** 構成の役割（色と TS / S / D / CS の札）。看板・書き出し・反対の声と返事には無い。 */
export function roleOf(card: HouseCard, size: HouseSize | null): Role | null {
  if (card === 'why') return size === 'one' ? 'reason' : 'topic'
  if (card === 'room' || card === 'thesis') return 'topic'
  if (card === 'conclusion') return 'conclusion'
  return card === 'so' || FURNITURE.includes(card) ? 'example' : null
}

/** 授業の呼び方の札（TS・S1・D1・CS。役割が無ければ空）。`reason` は何番目の理由か（0 から）。 */
export function termOf(card: HouseCard, size: HouseSize | null, reason: number | null): string {
  const role = roleOf(card, size)
  if (role === null) return ''
  if (role === 'topic') return 'TS'
  if (role === 'conclusion') return 'CS'
  const number = size === 'one' && reason !== null ? String(reason + 1) : ''
  return `${role === 'reason' ? 'S' : 'D'}${number}`
}

export interface EssaySentence {
  id: number
  card: HouseCard
  role: Role | null
  text: string
}

/** エッセイの並び（パラグラフごと。まだ書いていない所は無い）。つなぎを整えてあればその文にする。 */
export function essayOf(state: HouseState): EssaySentence[][] {
  const line = (part: HousePart): EssaySentence => ({
    id: part.id,
    card: part.card,
    role: roleOf(part.card, state.size),
    text: part.text,
  })
  const pick = (...cards: HouseCard[]) =>
    cards.flatMap((card) => state.parts.filter((p) => p.card === card)).map(line)
  const bodies = reasonsOf(state).map((r) => [r, ...contentsOf(state, r.id)].map(line))
  const paragraphs = [
    pick('hook', 'thesis'),
    ...(state.size === 'one' ? [[...pick('room'), ...bodies.flat()]] : bodies),
    pick('but', 'answer'),
    pick('conclusion'),
  ].filter((p) => p.length > 0)
  const polished = state.retell?.sentences ?? []
  if (polished.length !== paragraphs.flat().length) return paragraphs
  let i = 0
  return paragraphs.map((p) => p.map((s) => ({ ...s, text: polished[i++] ?? s.text })))
}

/** 保存してある 1 軒。 */
export interface House {
  id: number
  topic: HouseTopic
  source: 'ai' | 'own'
  /** 返事をまだもらっていない文。 */
  pending: HouseWriting | null
  records: HouseRecord[]
  createdAt: string
  /** 最後に書いた日時（まだなら null）。 */
  writtenAt: string | null
  finishedAt: string | null
}

/** 街で待っている住人のお題か（まだ始めていない、AI のお題）。 */
export function isWaiting(house: Pick<House, 'source' | 'records' | 'writtenAt'>): boolean {
  return house.source === 'ai' && house.records.length === 0 && house.writtenAt === null
}

export const HOUSE_TOPIC_BATCH = 10
const LOW_STOCK = 3

export function needsHouseTopics(
  houses: readonly Pick<House, 'source' | 'records' | 'writtenAt'>[],
): boolean {
  return houses.filter(isWaiting).length <= LOW_STOCK
}

/** 自分で書いた語数（書き直しも数える）。 */
export function wordsWritten(houses: readonly Pick<House, 'records'>[]): number {
  return houses
    .flatMap((house) => house.records)
    .reduce((sum, r) => sum + (r.type === 'write' ? countWords(r.text) : 0), 0)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const isIn = <T extends string>(list: readonly T[], value: unknown): value is T =>
  (list as readonly unknown[]).includes(value)
export const isHouseSize = (value: unknown): value is HouseSize => isIn(HOUSE_SIZES, value)
export const isHouseCard = (value: unknown): value is HouseCard => isIn(HOUSE_CARDS, value)
export const isHouseItem = (value: unknown): value is HouseItem => isIn(HOUSE_ITEMS, value)
export const isResident = (value: unknown): value is Resident => isIn(RESIDENTS, value)

/** DB に入れたお題を読む（形が違えば null）。 */
export function parseHouseTopic(json: string): HouseTopic | null {
  const value = parseJson(json)
  if (!isRecord(value)) return null
  const { question, ja, resident } = value
  if (typeof question !== 'string' || typeof ja !== 'string' || !isResident(resident)) return null
  return { question, ja, resident }
}

/** DB に入れた記録を読む（アプリが書いたものなので、種類と主な値だけ確かめる）。形が違えば null。 */
export function parseHouseRecords(json: string): HouseRecord[] | null {
  const value = parseJson(json)
  if (!Array.isArray(value)) return null
  const ok = value.every((r: unknown) => {
    if (!isRecord(r)) return false
    if (r['type'] === 'size') return isHouseSize(r['size'])
    if (r['type'] === 'write') {
      return isHouseCard(r['card']) && isRecord(r['reply']) && Array.isArray(r['questions'])
    }
    if (r['type'] === 'guess') return typeof r['text'] === 'string'
    if (r['type'] === 'retell') return isRecord(r['retell'])
    return r['type'] === 'remove' || r['type'] === 'move-in'
  })
  return ok ? (value as HouseRecord[]) : null
}

function parseJson(json: string): unknown {
  try {
    return JSON.parse(json)
  } catch {
    return null
  }
}
