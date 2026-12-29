import { isMultiParagraph } from '../shared/assignment.js'
import type { HouseRetell, HouseTopic } from '../shared/house.js'
import type { IdeaSuggestions, OutlineReview, ThemeSuggestion } from '../shared/ideas.js'
import type { PracticeReply, PracticeSpec, PracticeTopic } from '../shared/practice.js'
import type { CallJson } from './call.js'
import {
  buildDraftChatMessages,
  DRAFT_CHAT_SCHEMA,
  type DraftChatInput,
  draftChatSystem,
  parseDraftAnswer,
} from './draft-chat.js'
import {
  buildHouseReplyPrompt,
  buildHouseRetellPrompt,
  buildHouseTopicsPrompt,
  HOUSE_REPLY_SCHEMA,
  HOUSE_REPLY_SYSTEM,
  HOUSE_RETELL_SCHEMA,
  HOUSE_RETELL_SYSTEM,
  HOUSE_TOPICS_SCHEMA,
  HOUSE_TOPICS_SYSTEM,
  type HouseReplyInput,
  type HouseReplyOutput,
  type HouseRetellInput,
  type HouseTopicSpec,
  parseHouseReplyOutput,
  parseHouseRetellOutput,
  parseHouseTopicsOutput,
} from './house.js'
import {
  buildIdeasPrompt,
  buildThemesPrompt,
  IDEAS_SCHEMA,
  IDEAS_SYSTEM,
  type IdeasInput,
  parseIdeas,
  parseThemes,
  THEMES_SCHEMA,
  THEMES_SYSTEM,
} from './ideas.js'
import {
  buildOutlineReviewPrompt,
  isMultiParagraphs,
  OUTLINE_REVIEW_SCHEMA,
  type OutlineReviewInput,
  outlineSystem,
  parseOutlineReview,
} from './outline-review.js'
import {
  buildPracticePrompt,
  buildPracticeReplyPrompt,
  PAIR_REPLY_SYSTEM,
  PAIR_SCHEMA,
  PAIR_SYSTEM,
  PRACTICE_REPLY_SCHEMA,
  PRACTICE_REPLY_SYSTEM,
  PRACTICE_SCHEMA,
  PRACTICE_SYSTEM,
  type PracticeReplyInput,
  parsePairOutput,
  parsePracticeOutput,
  parsePracticeReplyOutput,
} from './practice.js'
import {
  buildQuestionPrompt,
  parseAnswer,
  QUESTION_SCHEMA,
  type QuestionInput,
  questionSystem,
} from './questions.js'
import {
  buildUserPrompt,
  OUTPUT_SCHEMA,
  parseScoringOutput,
  type ScoringInput,
  type ScoringOutput,
  scoringSystem,
} from './scoring.js'
import {
  buildTranslationPrompt,
  isMultiDraft,
  parseTranslationOutput,
  TRANSLATION_SCHEMA,
  type TranslationInput,
  translationSystem,
} from './translation.js'

/**
 * AI の機能（採点・アイデア出し・AI案への質問・STEP 3 の「AI に質問」・下書きの日本語訳・練習。
 * `docs/plans/archive/ai-scoring.md`・`ai-ideas.md`・`ai-followup-questions.md`・`draft-chat.md`）。
 *
 * - モデルは Claude Opus 5.5。採点は effort `high`（ぶれを抑える）、アイデア出しは `medium`（速さを取る）
 * - 呼び方は `callJson` で渡す: Claude Code（`claude-code.ts`。既定）か Anthropic API（`anthropic-api.ts`）
 * - 本文はログに出さない
 */

export interface ScoringResult {
  output: ScoringOutput
  /** 実際に採点したモデル（代わりのモデルが採点したらそのモデル）。 */
  model: string
}

export interface Ai {
  score(input: ScoringInput): Promise<ScoringResult>
  /** テーマの候補（`hint` は分野・キーワード。空でもよい）。 */
  suggestThemes(hint: string): Promise<ThemeSuggestion[]>
  /** 賛成・反対それぞれの理由と例の候補。 */
  suggestIdeas(input: IdeasInput): Promise<IdeaSuggestions>
  /** アウトラインへの指摘（ヒントだけ）。 */
  reviewOutline(input: OutlineReviewInput): Promise<OutlineReview>
  /** AI案の結果への質問に、日本語で答える（英文・直した項目は出さない）。 */
  answerQuestion(input: QuestionInput): Promise<string>
  /** STEP 3 の「AI に質問」: 下書きと課題を見て、自由な質問に答える（英語は制限しない）。 */
  answerDraftQuestion(input: DraftChatInput): Promise<string>
  /** 下書き（とタイトル）の日本語訳（直訳に近く）。`sentences` の並びのとおりの訳を返す（返ってこなかった文は空）。 */
  translate(input: TranslationInput): Promise<{ title: string; sentences: string[] }>
  /** 練習のお題（topic sentence）をまとめて作る。 */
  createPractice(spec: PracticeSpec): Promise<PracticeTopic[]>
  /** 2 つのパラグラフのお題（2 つ目の topic sentence を書く練習）をまとめて作る。 */
  createPairs(spec: PracticeSpec): Promise<PracticeTopic[]>
  /** 練習で書いた文を、サポートと detail などに分けて直す（判定はしない）。 */
  replyPractice(input: PracticeReplyInput): Promise<PracticeReply>
  /** エッセイの街のお題をまとめて作る。 */
  createHouseTopics(spec: HouseTopicSpec): Promise<HouseTopic[]>
  /** 街で書いた 1 文への、住人と先生の返事と、次の質問。 */
  replyHouse(input: HouseReplyInput): Promise<HouseReplyOutput>
  /** 書き上げたエッセイを、住人が自分の言葉で言い返す（つなぎも整える）。 */
  retellHouse(input: HouseRetellInput): Promise<HouseRetell>
}

export function createAi(callJson: CallJson): Ai {
  return {
    async score(input) {
      const { text, model } = await callJson({
        system: scoringSystem(isMultiParagraph(input.assignment)),
        user: buildUserPrompt(input),
        schema: OUTPUT_SCHEMA,
        effort: 'high',
      })
      return { output: parseScoringOutput(text), model }
    },
    async suggestThemes(hint) {
      const { text } = await callJson({
        system: THEMES_SYSTEM,
        user: buildThemesPrompt(hint),
        schema: THEMES_SCHEMA,
        effort: 'medium',
      })
      return parseThemes(text)
    },
    async suggestIdeas(input) {
      const { text } = await callJson({
        system: IDEAS_SYSTEM,
        user: buildIdeasPrompt(input),
        schema: IDEAS_SCHEMA,
        effort: 'medium',
      })
      return parseIdeas(text)
    },
    async reviewOutline(input) {
      const { text } = await callJson({
        system: outlineSystem(isMultiParagraphs(input.paragraphs)),
        user: buildOutlineReviewPrompt(input),
        schema: OUTLINE_REVIEW_SCHEMA,
        effort: 'medium',
      })
      return parseOutlineReview(text, input.outline)
    },
    async answerQuestion(input) {
      const { text } = await callJson({
        system: questionSystem(input.multi ?? false),
        user: buildQuestionPrompt(input),
        schema: QUESTION_SCHEMA,
        effort: 'medium',
      })
      return parseAnswer(text)
    },
    async answerDraftQuestion(input) {
      const { text } = await callJson({
        system: draftChatSystem(isMultiParagraph(input.assignment)),
        user: buildDraftChatMessages(input),
        schema: DRAFT_CHAT_SCHEMA,
        effort: 'medium',
      })
      return parseDraftAnswer(text)
    },
    async translate(input) {
      const { text } = await callJson({
        system: translationSystem(isMultiDraft(input.draft)),
        user: buildTranslationPrompt(input),
        schema: TRANSLATION_SCHEMA,
        effort: 'medium',
      })
      return parseTranslationOutput(text, input)
    },
    async createPractice(spec) {
      const { text } = await callJson({
        system: PRACTICE_SYSTEM,
        user: buildPracticePrompt(spec),
        schema: PRACTICE_SCHEMA,
        effort: 'medium',
      })
      return parsePracticeOutput(text, spec)
    },
    async createPairs(spec) {
      const { text } = await callJson({
        system: PAIR_SYSTEM,
        user: buildPracticePrompt(spec),
        schema: PAIR_SCHEMA,
        effort: 'medium',
      })
      return parsePairOutput(text, spec)
    },
    async replyPractice(input) {
      const { text } = await callJson({
        system: input.previous === null ? PRACTICE_REPLY_SYSTEM : PAIR_REPLY_SYSTEM,
        user: buildPracticeReplyPrompt(input),
        schema: PRACTICE_REPLY_SCHEMA,
        effort: 'medium',
      })
      return parsePracticeReplyOutput(text, input.step)
    },
    async createHouseTopics(spec) {
      const { text } = await callJson({
        system: HOUSE_TOPICS_SYSTEM,
        user: buildHouseTopicsPrompt(spec),
        schema: HOUSE_TOPICS_SCHEMA,
        effort: 'medium',
      })
      return parseHouseTopicsOutput(text, spec)
    },
    async replyHouse(input) {
      const { text } = await callJson({
        system: HOUSE_REPLY_SYSTEM,
        user: buildHouseReplyPrompt(input),
        schema: HOUSE_REPLY_SCHEMA,
        effort: 'medium',
      })
      return parseHouseReplyOutput(text, input)
    },
    async retellHouse(input) {
      const { text } = await callJson({
        system: HOUSE_RETELL_SYSTEM,
        user: buildHouseRetellPrompt(input),
        schema: HOUSE_RETELL_SCHEMA,
        effort: 'medium',
      })
      return parseHouseRetellOutput(text, input.state)
    },
  }
}
