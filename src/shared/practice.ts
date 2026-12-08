import type { Role } from './outline-roles.js'

/**
 * 練習: topic sentence にサポートを書き、detail・結論まで 1 文ずつ進める（`docs/plans/archive/support-practice.md`）。
 * サーバとブラウザで共有する型と純関数。
 *
 * - お題 = topic sentence 1 つ。AI がまとめて作り、溜めておく（`needsStock`）
 * - 次に何を書くかは、ここまでのパラグラフからアプリが決める（`nextStep`）
 * - 点数・合否・お手本は無い。日本語が混じっていてもよい
 */

/** 書く文の役割（topic sentence はお題にあるので書かない）。 */
export type PracticeRole = Exclude<Role, 'topic'>

export function isPracticeRole(value: unknown): value is PracticeRole {
  return value === 'reason' || value === 'example' || value === 'conclusion'
}

export interface PracticeTopic {
  /** topic sentence（英語）。 */
  topic: string
  /** その日本語訳。 */
  ja: string
  /** サポートを書くときにすること（日本語。「大都市に住む利点を 1 つ挙げて、…」）。 */
  task: string
}

/** 直した英文 1 つと、その役割。 */
export interface PracticePart {
  role: PracticeRole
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

/** ここまでのパラグラフ（topic sentence の後ろ）。 */
export function partsOf(turns: readonly PracticeTurn[]): PracticePart[] {
  return turns.flatMap((turn) => turn.parts)
}

/** 次に書く文: サポート → その detail → 2 つ目のサポート → その detail → 結論。できあがりなら null。 */
export function nextStep(parts: readonly PracticePart[]): PracticeRole | null {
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

/** 次の文の指示。書き終わっていれば null。 */
export function guideOf(
  { task }: Pick<PracticeTopic, 'task'>,
  parts: readonly PracticePart[],
): PracticeGuide | null {
  switch (nextStep(parts)) {
    case 'reason':
      return parts.length === 0
        ? {
            instruction: 'Write one supporting sentence for this topic sentence.',
            ja: `${task}具体的な例や体験は次に書くので、まだ要りません。`,
            starter: 'First, …',
          }
        : {
            instruction: 'Write your second supporting sentence.',
            ja: '1 つ目のサポートとは別の点を 1 つ、広く言える 1 文で書いてください。',
            starter: 'Second, …',
          }
    case 'example':
      return {
        instruction: 'Write a detail for your supporting sentence.',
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
  const rest: string[] = [...PRACTICE_FIELDS]
  const items: PracticeSpec['items'] = []
  while (items.length < PRACTICE_BATCH) {
    const [field] = rest.splice(Math.floor(random() * rest.length), 1)
    if (field === undefined) break
    const pattern = PRACTICE_PATTERNS[items.length % PRACTICE_PATTERNS.length] ?? ''
    items.push({ field, pattern })
  }
  return { items, recent: recent.slice(0, RECENT_TOPICS) }
}

type Progress = Pick<PracticeEntry, 'id' | 'writtenAt'>

/** 次に出すお題: まだ書いていないもののうち、いちばん前に作ったもの。無ければ null。 */
export function nextPractice<T extends Progress>(entries: readonly T[]): T | null {
  return entries.reduce<T | null>(
    (found, e) => (e.writtenAt === null && (found === null || e.id < found.id) ? e : found),
    null,
  )
}

/** 次のお題をまとめて作るころか。 */
export function needsStock(entries: readonly Progress[]): boolean {
  return entries.filter((e) => e.writtenAt === null).length <= LOW_STOCK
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

/** 保存したお題の JSON を読む。形が合わなければ null（手で壊しても画面は落とさない）。 */
export function parsePracticeTopic(json: string): PracticeTopic | null {
  const value = parseJson(json)
  if (!isRecord(value)) return null
  const { topic, ja, task } = value
  return typeof topic === 'string' && typeof ja === 'string' && typeof task === 'string'
    ? { topic, ja, task }
    : null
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
