/**
 * AI のアイデア出しの結果の形（`docs/plans/archive/ai-ideas.md`）。サーバとブラウザで共有する。
 *
 * - テーマの候補: opinion paragraph 向けの問い（英語）と日本語訳
 * - 理由・例の候補: 賛成側・反対側それぞれの意見（日本語）と、理由（日本語）・例（日本語）
 * - 理由・例の候補は、押したものだけをマップに足せる（`outline-ideas.ts`。`docs/plans/archive/add-ideas-to-map.md`）
 * - パラグラフごとに種類ごとの最新の 1 回分を、出したときの入力と一緒に DB に持つ（`SavedAiResults`。`docs/plans/archive/sqlite-storage.md`）
 */

export interface ThemeSuggestion {
  /** 英語の問い（例: Should students wear school uniforms?）。 */
  en: string
  /** 日本語訳。 */
  ja: string
}

export type Stance = 'for' | 'against'

/** 立場の名前（AI のプロンプト用。日本語のまま。画面は辞書の `ideas.stance`）。 */
export const STANCE_LABEL: Readonly<Record<Stance, string>> = { for: '賛成', against: '反対' }

export interface ReasonSuggestion {
  reason: string
  examples: string[]
}

export interface SideSuggestion {
  stance: Stance
  /** その立場の意見（日本語の 1 文）。 */
  opinion: string
  reasons: ReasonSuggestion[]
}

export interface IdeaSuggestions {
  sides: SideSuggestion[]
}

/** アウトラインへの AI の指摘。 */
export interface OutlineReview {
  /** 全体の一言（日本語）。 */
  summary: string
  findings: {
    /** アウトラインの項目からの引用（無ければ空。アウトラインに無い引用は消してある）。 */
    quote: string
    hint: string
  }[]
}

/** 保存する AI案の種類。 */
export const AI_KINDS = ['themes', 'ideas', 'outline'] as const
export type AiKind = (typeof AI_KINDS)[number]

export interface SavedThemes {
  /** 入れた分野・キーワード。 */
  hint: string
  themes: ThemeSuggestion[]
  /** 出した時刻（ISO8601）。 */
  createdAt: string
}

export interface SavedIdeas {
  /** 出したときの課題のテーマと条件。 */
  theme: string
  conditions: string
  ideas: IdeaSuggestions
  createdAt: string
}

export interface SavedOutlineReview {
  /** 出したときの課題のテーマと条件・アウトライン。 */
  theme: string
  conditions: string
  /** 出したときの課題のパラグラフ数の指定（課題の書式の `2`・`4-5`。指定なし・古い結果は無い = 空文字として比べる）。 */
  paragraphs?: string
  outline: string
  review: OutlineReview
  createdAt: string
}

/** AI案への質問と答え（`docs/plans/archive/ai-followup-questions.md`）。 */
export interface AiQuestion {
  question: string
  /** 日本語の答え。 */
  answer: string
  createdAt: string
}

/** 1 つの AI案に聞ける回数。 */
export const MAX_QUESTIONS = 10
/** 質問の長さの上限（文字）。 */
export const MAX_QUESTION_LENGTH = 1000

/** STEP 3 の「AI に質問」で聞ける回数（`docs/plans/archive/draft-chat.md`）。「はじめから」で消すとまた聞ける。 */
export const MAX_DRAFT_QUESTIONS = 30

/**
 * パラグラフの AI案（`GET /api/paragraphs/:id/ai`）。まだ出していない種類は null。
 * `questions` は種類ごとの質問と答え（古い順）。AI案を出し直すとその種類の分は消える。
 * `draftQuestions` は STEP 3 の「AI に質問」のやりとり（古い順）。
 */
export interface SavedAiResults {
  themes: SavedThemes | null
  ideas: SavedIdeas | null
  outline: SavedOutlineReview | null
  questions: Record<AiKind, AiQuestion[]>
  draftQuestions: AiQuestion[]
}

export function isAiKind(value: string): value is AiKind {
  return (AI_KINDS as readonly string[]).includes(value)
}

/** 理由・例の候補を出したあとで、課題のテーマか条件を変えたか（テーマは前後の空白を落として比べる）。 */
export function isIdeasStale(saved: SavedIdeas, theme: string, conditions: string): boolean {
  return saved.theme !== theme.trim() || saved.conditions !== conditions
}

/** アウトラインの指摘のあとで、アウトライン・課題のテーマか条件・パラグラフ数の指定を変えたか。 */
export function isOutlineReviewStale(
  saved: SavedOutlineReview,
  theme: string,
  conditions: string,
  outline: string,
  paragraphs = '',
): boolean {
  return (
    saved.outline !== outline ||
    saved.theme !== theme ||
    saved.conditions !== conditions ||
    (saved.paragraphs ?? '') !== paragraphs
  )
}
