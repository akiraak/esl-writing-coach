import type { Role } from './outline-roles.js'

/**
 * 練習: topic sentence にサポートを書き、detail・結論まで 1 文ずつ進める（`docs/plans/archive/support-practice.md`）。
 * サーバとブラウザで共有する型と純関数。
 *
 * - お題 = topic sentence 1 つ。AI がまとめて作り、溜めておく（`needsStock`）
 * - 次に何を書くかは、ここまでのパラグラフからアプリが決める（`nextStep`）
 * - 点数・合否・お手本は無い。日本語が混じっていてもよい
 */

/**
 * 何を練習するか: パラグラフ全体か、1 つのパーツだけか（`docs/plans/archive/practice-parts.md`）。
 * `second` = 2 つのパラグラフの、2 つ目の topic sentence（`docs/plans/archive/second-topic-sentence-practice.md`）。
 */
export const PRACTICE_MODES = [
  'whole',
  'topic',
  'second',
  'reason',
  'example',
  'conclusion',
] as const
export type PracticeMode = (typeof PRACTICE_MODES)[number]

export function isPracticeMode(value: unknown): value is PracticeMode {
  return (PRACTICE_MODES as readonly unknown[]).includes(value)
}

/** 書く文の役割（topic sentence を書くのは、そのパーツだけの練習のとき）。 */
export function isPracticeRole(value: unknown): value is Role {
  return isPracticeMode(value) && value !== 'whole' && value !== 'second'
}

/** 2 つのパラグラフの関係: 反対の面・比べる・付け加える。 */
export const PAIR_RELATIONS = ['contrast', 'compare', 'add'] as const
export type PairRelation = (typeof PAIR_RELATIONS)[number]

export function isPairRelation(value: unknown): value is PairRelation {
  return (PAIR_RELATIONS as readonly unknown[]).includes(value)
}

/** 2 つのパラグラフのお題で見せるサポート（英語。2 つずつ）。パラグラフ 1 の topic sentence は `PracticeTopic.topic`。 */
export interface PracticePair {
  relation: PairRelation
  first: string[]
  second: string[]
}

export interface PracticeTopic {
  /** topic sentence（英語）。2 つのパラグラフのお題では、パラグラフ 1 のもの。 */
  topic: string
  /** その日本語訳。 */
  ja: string
  /** サポートを書くときにすること（日本語。「大都市に住む利点を 1 つ挙げて、…」）。 */
  task: string
  /** パーツの練習で見せる文（英語。`GIVEN_ROLES` の順）。前に作ったお題には無い（空）。 */
  given: string[]
  /** 2 つのパラグラフのお題（`second` の練習だけで使う）。ほかのお題では null。 */
  pair: PracticePair | null
}

/** 直した英文 1 つと、その役割。 */
export interface PracticePart {
  role: Role
  text: string
}

export interface PracticeReply {
  /** 書いた中身への一言（日本語）。 */
  comment: string
  /** 書いたものを役割ごとに直した英文。文にできなかったときは空（同じ所をもう一度書く）。 */
  parts: PracticePart[]
  /** 覚えておくとよいこと（日本語）。 */
  tips: string[]
}

/** 1 回のやりとり（書いた文と AI の返事）。 */
export interface PracticeTurn extends PracticeReply {
  text: string
}

export interface PracticeEntry extends PracticeTopic {
  id: number
  createdAt: string
  /** 返事がまだ付いていない文（返事を待っている・失敗した）。無ければ null。 */
  text: string | null
  turns: PracticeTurn[]
  /** どの練習で書いたか（まだ書いていなければ `whole`）。 */
  mode: PracticeMode
  /** 最後に書いた時刻。まだ何も書いていなければ null。 */
  writtenAt: string | null
}

/** 1 回に書けるものの長さの上限。 */
export const MAX_PRACTICE_TEXT = 1000
/** 1 回に作るお題の数。 */
export const PRACTICE_BATCH = 10
/** まだ書いていないお題がこの数以下になったら、次をまとめて作る。 */
const LOW_STOCK = 3
/** 重ならないように AI に渡す、最近の topic sentence の数。 */
export const RECENT_TOPICS = 40
/** 書くサポートの数。 */
const SUPPORTS = 2

/** `given` の文の役割。 */
export const GIVEN_ROLES = ['reason', 'example', 'reason', 'example'] as const

/** 書いた文を直したもの。 */
export function partsOf(turns: readonly PracticeTurn[]): PracticePart[] {
  return turns.flatMap((turn) => turn.parts)
}

/** パーツの練習で、書く前から見せておく文。topic sentence を見せるかは `showsTopic`。 */
export function givenParts(given: readonly string[], mode: PracticeMode): PracticePart[] {
  const count = { whole: 0, reason: 0, example: 1, topic: 4, second: 0, conclusion: 4 }[mode]
  return GIVEN_ROLES.slice(0, count).flatMap((role, i) => {
    const text = given[i]
    return text === undefined ? [] : [{ role, text }]
  })
}

/** サポートだけの並び（2 つのパラグラフのお題で見せる）。 */
export function supportParts(texts: readonly string[]): PracticePart[] {
  return texts.map((text) => ({ role: 'reason', text }))
}

/** お題の topic sentence を見せるか（それを書く練習では見せない）。 */
export function showsTopic(mode: PracticeMode): boolean {
  return mode !== 'topic'
}

/**
 * 次に書く文。できあがりなら null。`parts` は書いた文を直したもの。
 * 全体の練習では、サポート → その detail → 2 つ目のサポート → その detail → 結論。パーツの練習では、それを 1 回だけ。
 */
export function nextStep(parts: readonly PracticePart[], mode: PracticeMode): Role | null {
  if (mode !== 'whole') {
    if (parts.length > 0) return null
    return mode === 'second' ? 'topic' : mode
  }
  const last = parts.at(-1)
  if (last?.role === 'conclusion') return null
  if (last?.role === 'reason') return 'example'
  return parts.filter((p) => p.role === 'reason').length < SUPPORTS ? 'reason' : 'conclusion'
}

export interface PracticeGuide {
  /** 英語の指示（どちらの UI でも出す）。 */
  instruction: string
  /** 日本語の説明（どちらの UI でも出す）。 */
  ja: string
  /** 書き出しの例。 */
  starter: string
}

/** 練習を始める前の説明。お題がまだ決まっていないので、どのお題にも合う文にする。 */
export const MODE_INTRO: Readonly<Record<PracticeMode, PracticeGuide>> = {
  whole: {
    instruction: 'Write a whole paragraph, one sentence at a time.',
    ja: 'topic sentence を見せます。サポート → detail → 2 つ目のサポート → detail → 結論の順に、1 文ずつ書きます。途中でやめても、続きから書けます。',
    starter: 'First, …',
  },
  topic: {
    instruction: 'Write a topic sentence for a paragraph.',
    ja: 'サポートと detail を 2 組見せます。全部をまとめて、何についてのパラグラフかを広く言う 1 文を書きます。',
    starter: 'There are several … / … has several …',
  },
  second: {
    instruction: 'Write the topic sentence for Paragraph 2.',
    ja: 'パラグラフ 1 と、パラグラフ 2 のサポートを見せます。パラグラフ 1 とつなげて、パラグラフ 2 で何を言うかを広く言う 1 文を書きます。',
    starter: 'Despite … , / While … , / In addition to … ,',
  },
  reason: {
    instruction: 'Write one supporting sentence for a topic sentence.',
    ja: 'topic sentence を見せます。それを支える点を 1 つ、広く言える 1 文で書きます。具体的な例や体験は要りません。',
    starter: 'First, …',
  },
  example: {
    instruction: 'Write a detail for a supporting sentence.',
    ja: 'topic sentence とサポートを 1 つ見せます。そのサポートを、例や自分の体験で具体的にします。1〜2 文で大丈夫です。',
    starter: 'For example, …',
  },
  conclusion: {
    instruction: 'Write a concluding sentence.',
    ja: '結論より前の全文を見せます。全体を別の言葉でまとめる 1 文を書きます。新しい点は足しません。',
    starter: 'In conclusion, …',
  },
}

/** 2 つ目の topic sentence の書き出しの例（学習ガイドの「パラグラフをつなぐ」の表現）。 */
const PAIR_STARTERS: Readonly<Record<PairRelation, string>> = {
  contrast: 'Despite … , / On the other hand, …',
  compare: 'While … , … / On the other hand, …',
  add: 'In addition to … , / Apart from … ,',
}

/** 次の文の指示。書き終わっていれば null。 */
export function guideOf(
  { task, pair }: Pick<PracticeTopic, 'task' | 'pair'>,
  parts: readonly PracticePart[],
  mode: PracticeMode,
): PracticeGuide | null {
  switch (nextStep(parts, mode)) {
    case 'topic':
      if (mode === 'second') {
        return {
          instruction: 'Write the topic sentence for Paragraph 2.',
          ja: 'パラグラフ 1 とつなげて、パラグラフ 2 で何を言うかを広く言う 1 文を書いてください。',
          starter: PAIR_STARTERS[pair?.relation ?? 'contrast'],
        }
      }
      return {
        instruction: 'Write a topic sentence for this paragraph.',
        ja: '上のサポートと detail を全部まとめて、何についてのパラグラフかを広く言う 1 文を書いてください。',
        starter: 'There are several … / … has several …',
      }
    case 'reason':
      return parts.length === 0
        ? {
            instruction: 'Write one supporting sentence for this topic sentence.',
            ja: `${task}${mode === 'whole' ? '具体的な例や体験は次に書くので、まだ要りません。' : '具体的な例や体験は要りません。'}`,
            starter: 'First, …',
          }
        : {
            instruction: 'Write your second supporting sentence.',
            ja: '1 つ目のサポートとは別の点を 1 つ、広く言える 1 文で書いてください。',
            starter: 'Second, …',
          }
    case 'example':
      return {
        instruction: `Write a detail for ${mode === 'whole' ? 'your' : 'this'} supporting sentence.`,
        ja: 'すぐ前のサポートを、例や自分の体験で具体的にしてください。1〜2 文で大丈夫です。',
        starter: 'For example, …',
      }
    case 'conclusion':
      return {
        instruction: 'Write a concluding sentence.',
        ja: '全体を別の言葉でまとめる 1 文を書いてください。新しい点は足しません。',
        starter: 'In conclusion, …',
      }
    case null:
      return null
  }
}

/** お題の分野（AI に渡す。画面には出さない）。 */
export const PRACTICE_FIELDS = [
  '大都市・田舎での暮らし',
  '一人暮らし・家族との暮らし',
  '学校生活・授業',
  '外国語の勉強',
  '留学・異文化',
  'アルバイト・仕事',
  'スマートフォン',
  'インターネット・SNS',
  '外食・自炊',
  '健康的な生活',
  '運動・スポーツ',
  '旅行',
  '電車・自転車・車',
  '買い物・お金の使い方',
  '友人関係',
  'ペット',
  '読書・映画・音楽',
  '時間の使い方・ストレス',
  '環境のために身近でできること',
  'オンライン授業・在宅勤務',
] as const

/** topic sentence の形（AI に渡す）。 */
export const PRACTICE_PATTERNS = [
  '利点（… has several advantages. / There are several benefits of …）',
  '意見（… should … . サポートはその理由）',
  '方法（There are several ways to …）',
  '欠点・問題（… has some disadvantages. / … can cause several problems）',
  '理由（There are several reasons why …）',
] as const

/** AI に作らせるお題の指定。分野と形は偏らないようにアプリが選ぶ（1 つの分野にお題 1 つ）。 */
export interface PracticeSpec {
  items: { field: string; pattern: string }[]
  recent: string[]
}

/** 次に作るお題の指定を選ぶ。`recent` は最近の topic sentence（新しい順）。 */
export function planPractice(
  recent: readonly string[],
  random: () => number = Math.random,
): PracticeSpec {
  return planWith(PRACTICE_PATTERNS, recent, random)
}

const GOOD_TO_BAD = 'contrast: パラグラフ 1 は良い点、パラグラフ 2 は悪い点'
const BAD_TO_GOOD = 'contrast: パラグラフ 1 は悪い点・大変な点、パラグラフ 2 は良い点'
const COMPARE = 'compare: パラグラフ 1 とパラグラフ 2 で、似た 2 つのもの（都会と田舎など）を比べる'
const ADD = 'add: パラグラフ 2 で、パラグラフ 1 と別の面の良い点（健康の次にお金など）を付け加える'

/** 2 つのパラグラフのお題の関係（AI に渡す）。授業の課題に合わせて「反対の面」を多くし、続かないように混ぜる。 */
export const PAIR_PATTERNS = [
  GOOD_TO_BAD,
  COMPARE,
  BAD_TO_GOOD,
  ADD,
  GOOD_TO_BAD,
  GOOD_TO_BAD,
  COMPARE,
  BAD_TO_GOOD,
  ADD,
  GOOD_TO_BAD,
] as const

/** 次に作る、2 つのパラグラフのお題の指定を選ぶ。`recent` は最近のパラグラフ 1 の topic sentence（新しい順）。 */
export function planPairs(
  recent: readonly string[],
  random: () => number = Math.random,
): PracticeSpec {
  return planWith(PAIR_PATTERNS, recent, random)
}

function planWith(
  patterns: readonly string[],
  recent: readonly string[],
  random: () => number,
): PracticeSpec {
  const rest: string[] = [...PRACTICE_FIELDS]
  const items: PracticeSpec['items'] = []
  while (items.length < PRACTICE_BATCH) {
    const [field] = rest.splice(Math.floor(random() * rest.length), 1)
    if (field === undefined) break
    items.push({ field, pattern: patterns[items.length % patterns.length] ?? '' })
  }
  return { items, recent: recent.slice(0, RECENT_TOPICS) }
}

type Progress = Pick<PracticeEntry, 'id' | 'writtenAt'>
type Stock = Progress & Pick<PracticeEntry, 'given' | 'pair'>

/** 2 つのパラグラフのお題は `second` だけ、ほかのお題は `second` 以外で使う。 */
export function fitsMode(pair: PracticePair | null, mode: PracticeMode): boolean {
  return (pair !== null) === (mode === 'second')
}

/** まだ書いていなくて、その練習に使えるお題か（見せる文が要る練習では、それがあるもの）。 */
function isUsable({ writtenAt, given, pair }: Stock, mode: PracticeMode): boolean {
  if (!fitsMode(pair, mode)) return false
  if (mode === 'second') return writtenAt === null
  const needsGiven = mode !== 'whole' && mode !== 'reason'
  return writtenAt === null && (!needsGiven || given.length === GIVEN_ROLES.length)
}

/**
 * 次に出すお題: その練習に使えるもののうち、いちばん前に作ったもの。無ければ null。
 * topic sentence の練習だけは、いちばん後に作ったもの（ほかの練習と同じお題だと、書く文が先に見えてしまう）。
 */
export function nextPractice<T extends Stock>(entries: readonly T[], mode: PracticeMode): T | null {
  const usable = entries.filter((e) => isUsable(e, mode)).toSorted((a, b) => a.id - b.id)
  return usable.at(mode === 'topic' ? -1 : 0) ?? null
}

/** 練習したもの（最後に書いた順）。 */
export function writtenPractice<T extends Progress>(entries: readonly T[]): T[] {
  return entries
    .filter((e) => e.writtenAt !== null)
    .toSorted((a, b) => (b.writtenAt ?? '').localeCompare(a.writtenAt ?? ''))
}

/** 次のお題をまとめて作るころか。 */
export function needsStock(entries: readonly Stock[], mode: PracticeMode): boolean {
  return entries.filter((e) => isUsable(e, mode)).length <= LOW_STOCK
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseJson(json: string): unknown {
  try {
    return JSON.parse(json)
  } catch {
    return null
  }
}

function parsePair(value: unknown): PracticePair | null {
  if (!isRecord(value) || !isPairRelation(value['relation'])) return null
  const texts = (raw: unknown) =>
    Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []
  const first = texts(value['first'])
  const second = texts(value['second'])
  if (first.length !== SUPPORTS || second.length !== SUPPORTS) return null
  return { relation: value['relation'], first, second }
}

/** 保存したお題の JSON を読む。形が合わなければ null（手で壊しても画面は落とさない）。 */
export function parsePracticeTopic(json: string): PracticeTopic | null {
  const value = parseJson(json)
  if (!isRecord(value)) return null
  const { topic, ja, task, given, pair: rawPair } = value
  if (typeof topic !== 'string' || typeof ja !== 'string' || typeof task !== 'string') return null
  const texts = Array.isArray(given) ? given.filter((x) => typeof x === 'string') : []
  const pair = parsePair(rawPair)
  // 組が壊れているお題を、1 つのパラグラフのお題として出さない
  if (pair === null && rawPair !== undefined && rawPair !== null) return null
  return { topic, ja, task, given: texts.length === GIVEN_ROLES.length ? texts : [], pair }
}

/** 保存したやりとりの JSON を読む。形が合わなければ null。 */
export function parsePracticeTurns(json: string): PracticeTurn[] | null {
  const value = parseJson(json)
  if (!Array.isArray(value)) return null
  const turns: PracticeTurn[] = []
  for (const raw of value as unknown[]) {
    if (!isRecord(raw)) return null
    const { text, comment, parts, tips } = raw
    if (typeof text !== 'string' || typeof comment !== 'string') return null
    if (!Array.isArray(parts) || !Array.isArray(tips)) return null
    turns.push({
      text,
      comment,
      parts: parts.flatMap((p: unknown) =>
        isRecord(p) && isPracticeRole(p['role']) && typeof p['text'] === 'string'
          ? [{ role: p['role'], text: p['text'] }]
          : [],
      ),
      tips: tips.filter((tip): tip is string => typeof tip === 'string'),
    })
  }
  return turns
}
