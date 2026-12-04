import { isMultiRange, parseRange } from '../shared/assignment.js'
import type { OutlineReview } from '../shared/ideas.js'
import { describeRange } from '../shared/stage-summary.js'
import { AiOutputError } from './errors.js'

/**
 * アウトラインへの AI の指摘のプロンプトと出力の検証（`docs/plans/archive/outline-ai-feedback.md`）。純関数。
 *
 * - 日本語のヒントだけを出し、**直した項目・書き換えた案は出させない**（骨組みは生徒が自分で作るため）
 * - 指摘の引用はアウトラインからそのまま。アウトラインに無い引用は消す（採点の `dropUnquotable` と同じ考え方）
 * - 複数のパラグラフの文章（課題のパラグラフ数が 2 以上。`docs/plans/archive/multi-paragraph-essay.md`）では、
 *   `P:` を付けた項目 = パラグラフ、という読み方を伝える（`outlineSystem(true)`）
 * - **役割は生徒が項目に付けたものだけ**（名前の頭の印。`docs/plans/archive/manual-outline-roles.md`）。どちらの形式でも印の読み方を伝え、
 *   印の無い項目（メモ）は指摘の対象にしない
 */

export const MAX_OUTLINE_FINDINGS = 6

/** 印の無い項目の扱い（どちらの形式でも）。 */
const MARK_RULE = '印の無い項目は生徒のメモ（考えかけ）で、構成には入りません。'

/** 複数のパラグラフの文章のアウトラインの読み方（AI案への質問のプロンプトでも使う）。 */
export const MULTI_OUTLINE_RULES = `アウトラインは字下げのテキストです。項目の名前の頭の印が、生徒が付けた役割です: 「P:」= パラグラフ（名前。本文にはなりません。その下の項目がそのパラグラフに属します）、「TS:」= topic sentence、「S:」= サポート（topic sentence を支える点）、「D:」= detail・例（サポートの子か、すぐ後ろに並べる）、「CS:」= concluding sentence。${MARK_RULE}CS は最後のパラグラフにあれば足ります。`

/** 1 パラグラフ（opinion paragraph）のアウトラインの読み方（AI案への質問のプロンプトでも使う）。 */
export const SINGLE_OUTLINE_RULES = `アウトラインは字下げのテキストです。項目の名前の頭の印が、生徒が付けた役割です: 「TS:」= 意見（topic sentence の元）、「S:」= 理由、「D:」= 例・詳細（理由の子か、すぐ後ろに並べる）、「CS:」= 結論。${MARK_RULE}`

/** 「見ること」の最後に足す、メモの扱い。 */
const MEMO_RULE =
  '- 印の無い項目（メモ）は指摘の対象にしません。役割の付いた項目が 1 つも無いときは、まず項目に役割を付けるよう全体の一言で伝えます'

/** システムプロンプト。`multi` は複数のパラグラフの文章（課題のパラグラフ数が 2 以上）。 */
export function outlineSystem(multi: boolean): string {
  return [
    'あなたは英語を第二言語として学ぶ日本人の大人を教える ESL のライティングの先生です。',
    ...(multi
      ? [
          '生徒が複数のパラグラフ（段落）からなる英語の文章を書く前に作ったアウトライン（字下げの骨組み。日本語でも英語でも）を見て、構成の問題を指摘します。',
          'どんな文章か（意見を述べる・良い点と悪い点を並べる など）は、課題のテーマと条件から読み取ります。課題に無い型（賛成か反対かを述べる など）は求めません。',
          MULTI_OUTLINE_RULES,
          '',
          '## 見ること',
          '- 各パラグラフの topic sentence が、そのパラグラフで言うことをはっきり示しているか',
          '- サポートが topic sentence を支えているか、サポートどうしが重なっていないか',
          '- detail・例が具体的で、そのサポートを支えているか',
          '- パラグラフの分け方が内容に合っているか、パラグラフどうしのつながりが分かるか',
          '- 結論が全体をまとめているか（新しい点を出していないか）',
          '- 課題の条件（パラグラフの数・サポートの数など）に合っているか',
          '- アウトラインが英語で書かれていても、見るのは構成です（英語の文法・綴りの誤りは指摘しません。下書きの段階で直します）',
          MEMO_RULE,
        ]
      : [
          '生徒が opinion paragraph を英語で書く前に、日本語で作ったアウトライン（字下げの骨組み）を見て、構成の問題を指摘します。',
          SINGLE_OUTLINE_RULES,
          '',
          '## 見ること',
          '- 意見がテーマの問いにはっきり答えているか（賛成か反対かが分かるか）',
          '- 理由が意見を支えているか、理由どうしが重なっていないか',
          '- 例・詳細が具体的で、その理由を支えているか',
          '- 結論が意見を言い換えて締めているか（新しい理由を出していないか）',
          '- 課題の条件（理由の数など）に合っているか',
          MEMO_RULE,
        ]),
    '',
    '## 守ること',
    '- **すべて日本語で**。**直した項目・書き換えた案・足すべき項目の文そのものは書きません**（生徒が自分で考えます）。何が問題か・何を考えればよいかを短いヒントで伝えます。',
    '- 指摘の quote には、問題のある項目をアウトラインから**1 文字も変えずに**抜き出します。全体についての指摘なら空文字にします。',
    `- 指摘は大事なものから、多くても ${MAX_OUTLINE_FINDINGS} つ。よくできていれば少なくてかまいません。`,
    '- summary は全体の一言（よい点を 1 つと、いちばん大事な直しどころ）を日本語 1〜2 文で。',
  ].join('\n')
}

/** 1 パラグラフの課題のシステムプロンプト（今までと同じ）。 */
export const OUTLINE_SYSTEM = outlineSystem(false)

export interface OutlineReviewInput {
  theme: string
  conditions: string
  /** 課題のパラグラフ数の指定（課題の書式の `2`・`4-5`。無ければ空文字 = 1 パラグラフ）。 */
  paragraphs?: string
  outline: string
}

/** パラグラフ数の指定（課題の書式の文字列）が、複数のパラグラフの文章のものか。読めなければ 1 パラグラフ。 */
export function isMultiParagraphs(paragraphs: string | undefined): boolean {
  const range = parseRange(paragraphs ?? '')
  return range !== null && isMultiRange(range)
}

export function buildOutlineReviewPrompt(input: OutlineReviewInput): string {
  const theme = input.theme.trim()
  const conditions = input.conditions.trim()
  const range = parseRange(input.paragraphs ?? '')
  const paragraphs = range === null ? null : describeRange(range, 'パラグラフ')
  return [
    '## テーマ',
    theme === '' ? '（未入力）' : theme,
    '',
    '## 課題の条件',
    conditions === '' ? '（なし）' : conditions,
    // パラグラフ数は、課題に指定があるときだけ渡す
    ...(paragraphs === null ? [] : ['', '## 課題のパラグラフ数の指定', paragraphs]),
    '',
    '## アウトライン',
    '<outline>',
    input.outline.replace(/\s+$/, ''),
    '</outline>',
  ].join('\n')
}

export const OUTLINE_REVIEW_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        properties: { quote: { type: 'string' }, hint: { type: 'string' } },
        required: ['quote', 'hint'],
        additionalProperties: false,
      },
    },
  },
  required: ['summary', 'findings'],
  additionalProperties: false,
} as const

const squash = (text: string) => text.replace(/\s+/g, ' ').trim()

/** AI の出力を検証する。アウトラインに無い引用は消し、空のヒントは捨て、6 つまでにする。 */
export function parseOutlineReview(raw: string, outline: string): OutlineReview {
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    throw new AiOutputError('アウトラインの指摘を JSON として読めません')
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new AiOutputError('アウトラインの指摘の形が違います')
  }
  const record = value as Record<string, unknown>
  const text = squash(outline)
  const findings = (Array.isArray(record['findings']) ? record['findings'] : [])
    .flatMap((f): OutlineReview['findings'] => {
      if (typeof f !== 'object' || f === null) return []
      const item = f as Record<string, unknown>
      const hint = typeof item['hint'] === 'string' ? item['hint'].trim() : ''
      if (hint === '') return []
      const quote = typeof item['quote'] === 'string' ? item['quote'].trim() : ''
      return [{ quote: quote !== '' && text.includes(squash(quote)) ? quote : '', hint }]
    })
    .slice(0, MAX_OUTLINE_FINDINGS)
  const summary = typeof record['summary'] === 'string' ? record['summary'].trim() : ''
  return { summary, findings }
}
