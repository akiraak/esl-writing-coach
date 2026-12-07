import Anthropic from '@anthropic-ai/sdk'
import { registerSecret } from '../log.js'
import { AI_MODEL, type CallJson } from './call.js'
import { AiApiError, AiRefusedError } from './errors.js'

/**
 * Anthropic API（API キー）での呼び出し。`.env` の `ESL_AI=api` のときに使う（既定は Claude Code。`claude-code.ts`）。
 *
 * - 出力は構造化出力（JSON スキーマ）。拒否されたら別のモデルでやり直す（サーバ側の `fallbacks: "default"`）。
 *   それでも拒否なら `AiRefusedError`、SDK の失敗・途中で切れたら `AiApiError`（API の層が SDK に依存しないように包む）
 */

function describeApiError(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) return 'API キーが正しくありません'
  if (error instanceof Anthropic.PermissionDeniedError)
    return 'API キーにこのモデルを使う権限がありません'
  if (error instanceof Anthropic.RateLimitError)
    return '呼び出しが多すぎます。少し待ってからもう一度'
  // APIConnectionError は APIError の子なので先に見る
  if (error instanceof Anthropic.APIConnectionError) return 'Anthropic API に繋がりません'
  if (error instanceof Anthropic.APIError)
    return `Anthropic API が失敗しました（HTTP ${error.status}）`
  return error instanceof Error ? error.message : String(error)
}

export function createApiCaller(apiKey: string): CallJson {
  registerSecret(apiKey)
  const client = new Anthropic({ apiKey })
  return async (request) => {
    let response: Anthropic.Beta.BetaMessage
    try {
      response = await client.beta.messages.create({
        model: AI_MODEL,
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        thinking: { type: 'adaptive' },
        output_config: {
          effort: request.effort,
          format: { type: 'json_schema', schema: request.schema },
        },
        system: request.system,
        messages:
          typeof request.user === 'string'
            ? [{ role: 'user', content: request.user }]
            : request.user,
      })
    } catch (error) {
      throw new AiApiError(describeApiError(error))
    }
    if (response.stop_reason === 'refusal') {
      throw new AiRefusedError('安全のための判定で断られました（代わりのモデルでも）')
    }
    if (response.stop_reason === 'max_tokens') {
      throw new AiApiError('結果が途中で切れました。もう一度お試しください')
    }
    const text = response.content
      .flatMap((block) => (block.type === 'text' ? [block.text] : []))
      .join('')
    return { text, model: response.model }
  }
}
