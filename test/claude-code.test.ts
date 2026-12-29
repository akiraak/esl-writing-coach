import assert from 'node:assert/strict'
import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import type { JsonRequest } from '../src/ai/call.js'
import {
  checkClaude,
  claudeArgs,
  claudeEnv,
  claudeInput,
  createClaudeCaller,
  parseClaudeResult,
} from '../src/ai/claude-code.js'
import { AiApiError, AiRefusedError } from '../src/ai/errors.js'

const REQUEST: JsonRequest = {
  system: 'S',
  user: '下書きの本文',
  schema: { type: 'object' },
  effort: 'high',
}

describe('claude に渡すもの', () => {
  it('API キー・ほかの CLAUDE*・Dropbox の秘密は渡さず、ログインに要るものは残す', () => {
    assert.deepEqual(
      claudeEnv({
        PATH: '/bin',
        HOME: '/h',
        ANTHROPIC_API_KEY: 'x',
        ANTHROPIC_AUTH_TOKEN: 'x',
        CLAUDECODE: '1',
        CLAUDE_CODE_EFFORT_LEVEL: 'low',
        CLAUDE_CODE_OAUTH_TOKEN: 't',
        CLAUDE_CONFIG_DIR: '/c',
        DROPBOX_APP_SECRET: 'x',
        CF_ACCESS_AUD: 'x',
        PUBLIC_HOST: 'x',
      }),
      { PATH: '/bin', HOME: '/h', CLAUDE_CODE_OAUTH_TOKEN: 't', CLAUDE_CONFIG_DIR: '/c' },
    )
  })

  it('引数に本文は入れず、道具は無し', () => {
    const args = claudeArgs(REQUEST)
    assert.ok(!args.join(' ').includes('下書きの本文'))
    assert.equal(args[args.indexOf('--tools') + 1], '')
    assert.equal(args[args.indexOf('--effort') + 1], 'high')
  })

  it('会話は順に並べる。1 つだけならそのまま', () => {
    assert.equal(claudeInput([{ role: 'user', content: 'q' }]), 'q')
    const text = claudeInput([
      { role: 'user', content: 'q1' },
      { role: 'assistant', content: 'a1' },
      { role: 'user', content: 'q2' },
    ])
    assert.match(
      text,
      /<user>\nq1\n<\/user>\n\n<assistant>\na1\n<\/assistant>\n\n<user>\nq2\n<\/user>$/,
    )
  })
})

describe('parseClaudeResult', () => {
  it('structured_output と、いちばん多く書いたモデルを返す', () => {
    const stdout = JSON.stringify({
      is_error: false,
      structured_output: { answer: 'x' },
      modelUsage: { small: { outputTokens: 3 }, big: { outputTokens: 90 } },
    })
    assert.deepEqual(parseClaudeResult(stdout), { text: '{"answer":"x"}', model: 'big' })
  })

  it('エラーの理由を伝え、拒否は AiRefusedError', () => {
    assert.throws(
      () => parseClaudeResult(JSON.stringify({ is_error: true, result: 'Please run /login' })),
      (e: unknown) => e instanceof AiApiError && e.message.includes('/login'),
    )
    assert.throws(
      () => parseClaudeResult(JSON.stringify({ is_error: true, stop_reason: 'refusal' })),
      AiRefusedError,
    )
    assert.throws(() => parseClaudeResult('{"is_error":false,"result":"hi"}'), AiApiError)
    assert.throws(
      () => parseClaudeResult('', 'unknown option'),
      (e: unknown) => e instanceof AiApiError && e.message.includes('unknown option'),
    )
  })
})

describe('createClaudeCaller（偽の claude）', () => {
  let dir: string
  let echo: string
  let hang: string
  before(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'esl-claude-'))
    const script = async (name: string, body: string) => {
      const file = path.join(dir, name)
      await writeFile(file, `#!${process.execPath}\n${body}\n`)
      await chmod(file, 0o755)
      return file
    }
    echo = await script(
      'echo.cjs',
      `if (process.argv[2] === '--version') { console.log('9.9 (fake)'); process.exit(0) }
       const input = require('node:fs').readFileSync(0, 'utf8')
       console.log(JSON.stringify({ is_error: false, structured_output: { input, key: process.env.ANTHROPIC_API_KEY ?? null } }))`,
    )
    hang = await script('hang.cjs', 'setInterval(() => {}, 1000)')
  })
  after(() => rm(dir, { recursive: true, force: true }))

  it('本文を標準入力で受け取り、API キーは見えない', async () => {
    const before = process.env['ANTHROPIC_API_KEY']
    process.env['ANTHROPIC_API_KEY'] = 'sk-test'
    try {
      const { text } = await createClaudeCaller({ command: echo })(REQUEST)
      assert.deepEqual(JSON.parse(text), { input: '下書きの本文', key: null })
    } finally {
      if (before === undefined) delete process.env['ANTHROPIC_API_KEY']
      else process.env['ANTHROPIC_API_KEY'] = before
    }
    assert.equal(await checkClaude(echo), '9.9 (fake)')
  })

  it('無いコマンド・終わらないときは AiApiError', async () => {
    const missing = path.join(dir, 'none')
    await assert.rejects(createClaudeCaller({ command: missing })(REQUEST), AiApiError)
    await assert.rejects(checkClaude(missing))
    await assert.rejects(
      createClaudeCaller({ command: hang, timeoutMs: 200 })(REQUEST),
      (e: unknown) => e instanceof AiApiError && e.message.includes('打ち切り'),
    )
  })
})
