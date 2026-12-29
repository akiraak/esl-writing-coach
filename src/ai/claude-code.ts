import { execFile, spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { promisify } from 'node:util'
import { AI_MODEL, type CallJson, type JsonRequest } from './call.js'
import { AiApiError, AiRefusedError } from './errors.js'

/**
 * ログイン済みの Claude Code（`claude -p`）での呼び出し（既定。`docs/plans/archive/claude-code-backend.md`）。
 *
 * - 自分の PC で自分だけが使う前提。ログインは `claude` に任せ、ログイン情報のファイルには触らない
 * - 文章を返すだけにする: 道具・MCP・スキル・設定・CLAUDE.md は読ませず、一時フォルダで動かし、セッションも残さない
 * - 下書きなどの本文は標準入力で渡す（引数はほかのプロセスから見える）。本文はログに出さない
 */

/** 1 回の呼び出しを打ち切るまで（採点は 1 分ほどかかる）。 */
const TIMEOUT_MS = 5 * 60 * 1000

type Env = Record<string, string | undefined>

/** ログインに要るもの（ほかの `CLAUDE*` は effort などを上書きしうるので渡さない）。 */
const KEEP = new Set(['CLAUDE_CONFIG_DIR', 'CLAUDE_CODE_OAUTH_TOKEN'])

/**
 * `claude` に渡す環境変数。`ANTHROPIC_API_KEY` があるとサブスクリプションではなく API キーが使われるので除く。
 * Dropbox と公開モードの値も、要らないので渡さない。
 */
export function claudeEnv(env: Env): Env {
  return Object.fromEntries(
    Object.entries(env).filter(
      ([name]) => KEEP.has(name) || !/^(ANTHROPIC|CLAUDE|DROPBOX|CF_ACCESS|PUBLIC_HOST)/.test(name),
    ),
  )
}

export function claudeArgs(request: Pick<JsonRequest, 'system' | 'schema' | 'effort'>): string[] {
  return [
    '-p',
    '--model',
    AI_MODEL,
    '--effort',
    request.effort,
    '--output-format',
    'json',
    '--json-schema',
    JSON.stringify(request.schema),
    '--system-prompt',
    request.system,
    '--tools',
    '',
    '--safe-mode',
    '--strict-mcp-config',
    '--disable-slash-commands',
    '--setting-sources',
    '',
    '--no-session-persistence',
  ]
}

/** 標準入力で渡す文。続きの会話は 1 つのメッセージに順に並べる（`claude -p` に会話を渡す形が無いため）。 */
export function claudeInput(user: JsonRequest['user']): string {
  if (typeof user === 'string') return user
  const [only] = user
  if (user.length === 1 && only !== undefined) return only.content
  return [
    '以下は、生徒（user）とあなた（assistant）のこれまでの会話です。古い順に並んでいます。会話の続きとして、最後の user のメッセージに答えてください。',
    '「その英文」「それ」などは、まず直前の assistant の答えを指すものとして読みます。',
    ...user.map((m) => `<${m.role}>\n${m.content}\n</${m.role}>`),
  ].join('\n\n')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 実際に答えたモデル（いちばん多く書いたもの）。 */
function modelOf(usage: unknown): string {
  if (!isRecord(usage)) return AI_MODEL
  const written = (value: unknown) => (isRecord(value) ? Number(value['outputTokens'] ?? 0) : 0)
  const [top] = Object.entries(usage).sort(([, a], [, b]) => written(b) - written(a))
  return top?.[0] ?? AI_MODEL
}

/** `--output-format json` の結果を読む。`stderr` は結果が無いときの理由に使う。 */
export function parseClaudeResult(stdout: string, stderr = ''): { text: string; model: string } {
  let value: unknown
  try {
    value = JSON.parse(stdout)
  } catch {
    const reason = stderr.trim().slice(0, 300)
    throw new AiApiError(`Claude Code の結果を読めません${reason === '' ? '' : `: ${reason}`}`)
  }
  if (!isRecord(value)) throw new AiApiError('Claude Code の結果の形が違います')
  if (value['stop_reason'] === 'refusal') {
    throw new AiRefusedError('安全のための判定で断られました')
  }
  if (value['is_error'] === true) {
    // ログインが切れた・利用枠を使い切ったなど
    const reason = typeof value['result'] === 'string' ? value['result'].trim().slice(0, 300) : ''
    throw new AiApiError(`Claude Code: ${reason === '' ? String(value['subtype']) : reason}`)
  }
  if (!isRecord(value['structured_output'])) {
    throw new AiApiError('Claude Code が決めた形で答えませんでした。もう一度お試しください')
  }
  return { text: JSON.stringify(value['structured_output']), model: modelOf(value['modelUsage']) }
}

/** `claude` が動くか確かめて、版を返す。 */
export async function checkClaude(command: string): Promise<string> {
  const { stdout } = await promisify(execFile)(command, ['--version'], {
    env: claudeEnv(process.env),
    timeout: 15_000,
  })
  return stdout.trim()
}

export interface ClaudeOptions {
  command: string
  timeoutMs?: number
}

export function createClaudeCaller(options: ClaudeOptions): CallJson {
  const timeoutMs = options.timeoutMs ?? TIMEOUT_MS
  return (request) =>
    new Promise((resolve, reject) => {
      const child = spawn(options.command, claudeArgs(request), {
        cwd: tmpdir(),
        env: claudeEnv(process.env),
        stdio: ['pipe', 'pipe', 'pipe'],
      })
      let timedOut = false
      const timer = setTimeout(() => {
        timedOut = true
        child.kill('SIGKILL')
      }, timeoutMs)
      let stdout = ''
      let stderr = ''
      child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
        stdout += chunk
      })
      child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
        stderr += chunk
      })
      child.on('error', (error) => {
        clearTimeout(timer)
        reject(new AiApiError(`Claude Code を起動できません: ${error.message}`))
      })
      child.on('close', () => {
        clearTimeout(timer)
        if (timedOut) {
          reject(new AiApiError('時間がかかりすぎたので打ち切りました。もう一度お試しください'))
          return
        }
        try {
          resolve(parseClaudeResult(stdout, stderr))
        } catch (error) {
          reject(error)
        }
      })
      // 読み終える前に終わったとき（EPIPE）は、close で結果を見る
      child.stdin.on('error', () => {})
      child.stdin.end(claudeInput(request.user))
    })
}
