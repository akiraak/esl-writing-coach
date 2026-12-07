import type { ChatMessage } from './draft-chat.js'

/** AI の呼び出し方（Claude Code・Anthropic API）に共通の型。 */

export const AI_MODEL = 'claude-opus-5-5'

export interface JsonRequest {
  system: string
  /** ユーザーのメッセージ 1 つ。続きの会話（「AI に質問」）のときはメッセージの並び。 */
  user: string | ChatMessage[]
  schema: { [key: string]: unknown }
  effort: 'medium' | 'high'
}

/** 1 回呼んで、構造化出力の JSON の文字列と、実際に答えたモデルを返す。失敗は `AiApiError`・拒否は `AiRefusedError`。 */
export type CallJson = (request: JsonRequest) => Promise<{ text: string; model: string }>
