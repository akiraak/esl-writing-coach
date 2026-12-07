import { PHRASES, type PhraseGroup } from './guide.js'
import type { Role } from './outline-roles.js'

/**
 * パーツの練習（`docs/plans/archive/parts-practice.md`）。サーバとブラウザで共有する型と純関数。
 *
 * - お題 = 短い文章の 1 か所を空欄にしたもの。前後を見ながらそこを書く。抜いた元の文がお手本になる
 * - 文章は出題の前に AI が作る（1 回の生成 = 1 つのお題）。文の並びは種類ごとに決まっている（`shapeOf`）
 * - 結論（CS）は CS の練習でだけ作る（ほかの種類では TS の答えが見えてしまうため）
 */

/** 種類: TS / つなぎの TS（2 つ目のパラグラフの TS）/ サポート / detail / CS。 */
export const PRACTICE_KINDS = ['topic', 'link', 'support', 'detail', 'conclusion'] as const
export type PracticeKind = (typeof PRACTICE_KINDS)[number]

export function isPracticeKind(value: unknown): value is PracticeKind {
  return typeof value === 'string' && (PRACTICE_KINDS as readonly string[]).includes(value)
}

export interface PracticeSentence {
  role: Role
  text: string
}

/** 文章の中の位置（どちらも 0 から）。 */
export interface PracticeTarget {
  paragraph: number
  sentence: number
}

/** お題の中身（DB の `practice_questions.json`）。 */
export interface PracticeText {
  theme: string
  /** 分野（`PRACTICE_FIELDS`）。続けて同じ分野にならないように覚えておく。 */
  field: string
  /** 文章（お手本を含む）。 */
  paragraphs: PracticeSentence[][]
  /** 抜く所。 */
  target: PracticeTarget
  /** 抜く所で言うこと（日本語）。 */
  hint: string
}

/** AI に見てもらった指摘。 */
export interface PracticeFinding {
  /** 書いた文からの引用。空なら全体について。 */
  quote: string
  /** ヒント（日本語）。 */
  hint: string
  /** 修正例の英文。無ければ空。 */
  fix: string
}

/** AI に見てもらった結果（最新の 1 回分。DB の `practice_questions.review_json`）。点数は付けない。 */
export interface PracticeReview {
  /** パーツの役目を果たしているか。 */
  ok: boolean
  /** 一言（日本語）。 */
  comment: string
  findings: PracticeFinding[]
  /** 見てもらったときの文（後で変わったか比べる）。 */
  answer: string
  reviewedAt: string
}

/** 答えの長さの上限。 */
export const MAX_PRACTICE_ANSWER = 1000

export interface PracticeQuestion extends PracticeText {
  id: number
  kind: PracticeKind
  createdAt: string
  /** 書いた文（最新の 1 回分）。まだなら null。 */
  answer: string | null
  answeredAt: string | null
  review: PracticeReview | null
}

/** パラグラフの中の文の印（並びは `shapeOf` と同じ）。 */
export const PRACTICE_TAGS = ['TS', 'S1', 'D1', 'S2', 'D2', 'CS'] as const

/** パラグラフの中の並び（TS S1 D1 S2 D2）。 */
const BODY: readonly Role[] = ['topic', 'reason', 'example', 'reason', 'example']

/** 種類ごとの文章の形（パラグラフごとの役割の並び）。 */
export function shapeOf(kind: PracticeKind): readonly (readonly Role[])[] {
  if (kind === 'link') return [BODY, BODY]
  if (kind === 'conclusion') return [[...BODY, 'conclusion']]
  return [BODY]
}

/** 抜く所になりうる位置（S・D は 1 番と 2 番の 2 つ）。 */
export function targetsOf(kind: PracticeKind): readonly PracticeTarget[] {
  switch (kind) {
    case 'topic':
      return [{ paragraph: 0, sentence: 0 }]
    case 'link':
      return [{ paragraph: 1, sentence: 0 }]
    case 'support':
      return [1, 3].map((sentence) => ({ paragraph: 0, sentence }))
    case 'detail':
      return [2, 4].map((sentence) => ({ paragraph: 0, sentence }))
    case 'conclusion':
      return [{ paragraph: 0, sentence: 5 }]
  }
}

/** 文章の分野（AI に渡す。画面には出さない）。 */
export const PRACTICE_FIELDS = [
  '学校生活',
  '家族・家での暮らし',
  'スマートフォン・インターネット',
  '食べ物・料理',
  '旅行',
  '環境',
  '仕事・アルバイト',
  '趣味・娯楽',
  'スポーツ・健康',
  '町と田舎・住む場所',
  '買い物・お金',
  '外国語・異文化',
  '動物・ペット',
  '交通・乗り物',
] as const

/** 文章の書き方。`opinion` = 意見を言う / `explain` = 良い点・特徴などを説明する。 */
export type PracticeStyle = 'opinion' | 'explain'
/** 2 つのパラグラフのつながり。 */
export type PracticeRelation = 'contrast' | 'addition' | 'comparison'

/** AI に作らせるお題の指定（偏らないようにアプリが選ぶ）。 */
export interface PracticeSpec {
  kind: PracticeKind
  field: string
  target: PracticeTarget
  style: PracticeStyle
  /** つなぎの TS のときだけ使う。 */
  relation: PracticeRelation
  /** 最近のお題のテーマ（重ならないように）。 */
  recentThemes: string[]
}

const MAX_RECENT_THEMES = 20
/** この数の最近のお題と同じ分野は選ばない。 */
const AVOID_FIELDS = 7

function pick<T>(items: readonly T[], random: () => number): T {
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))] as T
}

/** 次に作るお題の指定を選ぶ。`recent` は今までのお題（新しい順）。 */
export function planPractice(
  kind: PracticeKind,
  recent: readonly Pick<PracticeText, 'theme' | 'field'>[],
  random: () => number = Math.random,
): PracticeSpec {
  const avoid = new Set(recent.slice(0, AVOID_FIELDS).map((q) => q.field))
  return {
    kind,
    field: pick(
      PRACTICE_FIELDS.filter((f) => !avoid.has(f)),
      random,
    ),
    target: pick(targetsOf(kind), random),
    style: pick(['opinion', 'explain'] as const, random),
    relation: pick(['contrast', 'addition', 'comparison'] as const, random),
    recentThemes: recent.slice(0, MAX_RECENT_THEMES).map((q) => q.theme),
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 保存したお題の JSON を読む。種類の形と合わなければ null（手で壊しても画面は落とさない）。 */
export function parsePracticeText(kind: PracticeKind, json: string): PracticeText | null {
  let value: unknown
  try {
    value = JSON.parse(json)
  } catch {
    return null
  }
  if (!isRecord(value) || !Array.isArray(value['paragraphs']) || !isRecord(value['target'])) {
    return null
  }
  const { theme, field, hint, target } = value
  if (typeof theme !== 'string' || typeof hint !== 'string') return null
  const shape = shapeOf(kind)
  const raw: unknown[] = value['paragraphs']
  if (raw.length !== shape.length) return null
  const paragraphs: PracticeSentence[][] = []
  for (const [p, roles] of shape.entries()) {
    const sentences = raw[p]
    if (!Array.isArray(sentences) || sentences.length !== roles.length) return null
    const out: PracticeSentence[] = []
    for (const [i, role] of roles.entries()) {
      const s: unknown = sentences[i]
      if (!isRecord(s) || s['role'] !== role || typeof s['text'] !== 'string') return null
      out.push({ role, text: s['text'] })
    }
    paragraphs.push(out)
  }
  const found = targetsOf(kind).find(
    (t) => t.paragraph === target['paragraph'] && t.sentence === target['sentence'],
  )
  if (found === undefined) return null
  return {
    theme,
    field: typeof field === 'string' ? field : '',
    paragraphs,
    target: { ...found },
    hint,
  }
}

/** 保存した結果の JSON を読む。形が合わなければ null。 */
export function parsePracticeReview(json: string): PracticeReview | null {
  let value: unknown
  try {
    value = JSON.parse(json)
  } catch {
    return null
  }
  if (!isRecord(value) || typeof value['ok'] !== 'boolean' || !Array.isArray(value['findings'])) {
    return null
  }
  const str = (v: unknown) => (typeof v === 'string' ? v : '')
  return {
    ok: value['ok'],
    comment: str(value['comment']),
    findings: value['findings'].flatMap((f: unknown) =>
      isRecord(f) ? [{ quote: str(f['quote']), hint: str(f['hint']), fix: str(f['fix']) }] : [],
    ),
    answer: str(value['answer']),
    reviewedAt: str(value['reviewedAt']),
  }
}

type Progress = Pick<PracticeQuestion, 'id' | 'kind' | 'answer'>

/** 次に出すお題: その種類でまだ書いていないもののうち、いちばん前に作ったもの（`except` は除く）。無ければ null。 */
export function nextPractice<T extends Progress>(
  questions: readonly T[],
  kind: PracticeKind,
  except: number | null = null,
): T | null {
  return questions.reduce<T | null>(
    (found, q) =>
      q.kind === kind && q.answer === null && q.id !== except && (found === null || q.id < found.id)
        ? q
        : found,
    null,
  )
}

/** 開いたお題の次を作り置きするか（まだ書いていないお題を開いていて、ほかに作り置きが無いとき）。 */
export function needsStock(questions: readonly Progress[], opened: Progress): boolean {
  return opened.answer === null && nextPractice(questions, opened.kind, opened.id) === null
}

/** その種類で使う表現（学習ガイドの表現集から）。 */
export function practicePhrases(kind: PracticeKind): readonly PhraseGroup[] {
  if (kind === 'link') return PHRASES.filter((g) => g.linking === true)
  const target = targetsOf(kind)[0]
  const role = target === undefined ? undefined : shapeOf(kind)[target.paragraph]?.[target.sentence]
  return PHRASES.filter((g) => g.role === role)
}
