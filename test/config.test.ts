import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  ConfigError,
  DEFAULT_DROPBOX_ROOT,
  DEFAULT_PORT,
  loadAiConfig,
  loadDropboxConfig,
  loadPublicConfig,
  parsePort,
} from '../src/config.js'

const DROPBOX_ENV = {
  DROPBOX_APP_KEY: 'key',
  DROPBOX_APP_SECRET: 'secret',
  DROPBOX_REFRESH_TOKEN: 'refresh',
}

describe('parsePort', () => {
  it('未設定なら既定（3016）', () => {
    assert.equal(parsePort(undefined), DEFAULT_PORT)
    assert.equal(DEFAULT_PORT, 3016)
  })

  it('1〜65535 の整数だけ', () => {
    assert.equal(parsePort('8080'), 8080)
    for (const bad of ['0', '65536', '3.5', 'abc']) assert.throws(() => parsePort(bad), ConfigError)
  })
})

describe('loadDropboxConfig', () => {
  it('3 つの値がそろえば読める。保存先の既定は /akira/Documents/esl-writing', () => {
    const config = loadDropboxConfig(DROPBOX_ENV)
    assert.deepEqual(config, {
      appKey: 'key',
      appSecret: 'secret',
      refreshToken: 'refresh',
      root: DEFAULT_DROPBOX_ROOT,
    })
    assert.equal(DEFAULT_DROPBOX_ROOT, '/akira/Documents/esl-writing')
  })

  it('足りない値を名前で知らせる（空白だけも未設定）', () => {
    assert.throws(
      () => loadDropboxConfig({ ...DROPBOX_ENV, DROPBOX_REFRESH_TOKEN: '  ' }),
      (error: unknown) =>
        error instanceof ConfigError && error.message.includes('DROPBOX_REFRESH_TOKEN'),
    )
  })

  it('保存先の末尾の / を落とす。/ で始まらない・ルートそのものは断る', () => {
    assert.equal(loadDropboxConfig({ ...DROPBOX_ENV, DROPBOX_ROOT: '/x/y/' }).root, '/x/y')
    assert.throws(() => loadDropboxConfig({ ...DROPBOX_ENV, DROPBOX_ROOT: 'x/y' }), ConfigError)
    assert.throws(() => loadDropboxConfig({ ...DROPBOX_ENV, DROPBOX_ROOT: '/' }), ConfigError)
  })
})

describe('loadAiConfig', () => {
  it('既定は Claude Code（API キーがあっても）。場所は ESL_CLAUDE_PATH', () => {
    assert.deepEqual(loadAiConfig({}), { provider: 'claude', command: 'claude' })
    assert.deepEqual(loadAiConfig({ ANTHROPIC_API_KEY: 'sk', ESL_CLAUDE_PATH: '/x/claude' }), {
      provider: 'claude',
      command: '/x/claude',
    })
  })

  it('ESL_AI=api は API キーを読み、無い・空なら null。知らない値は ConfigError', () => {
    assert.deepEqual(loadAiConfig({ ESL_AI: 'api', ANTHROPIC_API_KEY: ' sk-ant-test ' }), {
      provider: 'api',
      apiKey: 'sk-ant-test',
    })
    assert.equal(loadAiConfig({ ESL_AI: 'api' }), null)
    assert.equal(loadAiConfig({ ESL_AI: 'api', ANTHROPIC_API_KEY: '  ' }), null)
    assert.throws(() => loadAiConfig({ ESL_AI: 'gpt' }), ConfigError)
  })
})

describe('loadPublicConfig（公開モード）', () => {
  const env = {
    PUBLIC_HOST: 'App.example.com',
    CF_ACCESS_TEAM: 'team',
    CF_ACCESS_AUD: 'aud',
    CF_ACCESS_EMAIL: 'a@example.com, b@example.com',
  }

  it('4 つとも無ければローカルだけ、全部あれば公開モード', () => {
    assert.equal(loadPublicConfig({}), null)
    assert.deepEqual(loadPublicConfig(env), {
      host: 'app.example.com',
      access: { team: 'team', aud: 'aud', emails: ['a@example.com', 'b@example.com'] },
    })
  })

  it('一部だけなら起動しない（認証の抜けたまま公開しない）', () => {
    for (const name of Object.keys(env)) {
      assert.throws(() => loadPublicConfig({ ...env, [name]: '' }), ConfigError, name)
    }
    assert.throws(() => loadPublicConfig({ PUBLIC_HOST: 'app.example.com' }), ConfigError)
  })

  it('名前に https:// やポートが付いていれば断る。メールアドレスが , だけでも断る', () => {
    for (const host of ['https://app.example.com', 'app.example.com:443', 'localhost']) {
      assert.throws(() => loadPublicConfig({ ...env, PUBLIC_HOST: host }), ConfigError, host)
    }
    assert.throws(() => loadPublicConfig({ ...env, CF_ACCESS_EMAIL: ' , ' }), ConfigError)
  })
})
