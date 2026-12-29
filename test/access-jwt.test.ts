import assert from 'node:assert/strict'
import { createSign, generateKeyPairSync } from 'node:crypto'
import { describe, it } from 'node:test'
import {
  type AccessJwk,
  accessCertsUrl,
  accessIssuer,
  createAccessVerifier,
  verifyAccessJwt,
} from '../src/server/access-jwt.js'

/**
 * Cloudflare Access の JWT 検証。
 * 通してはいけないもの（署名不正・aud 違い・期限切れ・許可外 email・alg: none・
 * service token）を 1 つずつ確かめる。
 */

const TEAM = 'akiraak'
const AUD = 'aud-tag'
const EMAIL = 'user@example.com'
const ISSUER = accessIssuer(TEAM)

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const other = generateKeyPairSync('rsa', { modulusLength: 2048 })

const KID = 'kid-1'
const jwk: AccessJwk = { ...publicKey.export({ format: 'jwk' }), kid: KID }
const KEYS = [jwk]

const NOW = new Date('2026-09-05T12:00:00Z')
const nowSeconds = Math.floor(NOW.getTime() / 1000)

function encode(value: unknown): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url')
}

function makeToken(
  payload: Record<string, unknown> = {},
  options: { kid?: string; alg?: string; key?: typeof privateKey } = {},
): string {
  const header = encode({ alg: options.alg ?? 'RS256', kid: options.kid ?? KID, typ: 'JWT' })
  const body = encode({
    iss: ISSUER,
    aud: AUD,
    email: EMAIL,
    exp: nowSeconds + 3600,
    iat: nowSeconds,
    ...payload,
  })
  const signature = createSign('sha256')
    .update(`${header}.${body}`)
    .sign(options.key ?? privateKey)
    .toString('base64url')
  return `${header}.${body}.${signature}`
}

function verify(token: string, emails: string[] = [EMAIL]) {
  return verifyAccessJwt({ token, keys: KEYS, issuer: ISSUER, aud: AUD, emails, now: NOW })
}

describe('verifyAccessJwt', () => {
  it('正しい JWT を通し、email を返す', () => {
    assert.deepEqual(verify(makeToken()), { ok: true, email: EMAIL })
  })

  it('email の大文字小文字は区別しない', () => {
    assert.deepEqual(verify(makeToken({ email: 'User@Example.com' })), {
      ok: true,
      email: 'User@Example.com',
    })
  })

  it('aud が配列でも、その中に含まれていれば通す', () => {
    assert.equal(verify(makeToken({ aud: ['other', AUD] })).ok, true)
  })

  it('別の鍵で署名された JWT を弾く', () => {
    const result = verify(makeToken({}, { key: other.privateKey }))
    assert.deepEqual(result, { ok: false, reason: '署名が検証できません' })
  })

  it('署名を書き換えた JWT を弾く', () => {
    const [header, body] = makeToken().split('.')
    const result = verify(`${header}.${body}.${Buffer.from('nope').toString('base64url')}`)
    assert.equal(result.ok, false)
  })

  it('ペイロードを書き換えた JWT を弾く（署名が合わなくなる）', () => {
    const [header, , signature] = makeToken().split('.')
    const forged = encode({ iss: ISSUER, aud: AUD, email: EMAIL, exp: nowSeconds + 3600 })
    const result = verify(`${header}.${forged}.${signature}`)
    assert.deepEqual(result, { ok: false, reason: '署名が検証できません' })
  })

  it('alg: none を弾く', () => {
    const header = encode({ alg: 'none', kid: KID, typ: 'JWT' })
    const body = encode({ iss: ISSUER, aud: AUD, email: EMAIL, exp: nowSeconds + 3600 })
    const result = verify(`${header}.${body}.`)
    assert.equal(result.ok, false)
    assert.match((result as { reason: string }).reason, /alg/)
  })

  it('aud が一致しない JWT を弾く（別アプリの JWT の使い回し）', () => {
    assert.deepEqual(verify(makeToken({ aud: 'other-app' })), {
      ok: false,
      reason: 'aud が一致しません',
    })
  })

  it('iss が一致しない JWT を弾く（別チームの JWT）', () => {
    assert.deepEqual(verify(makeToken({ iss: accessIssuer('someone-else') })), {
      ok: false,
      reason: 'iss が一致しません',
    })
  })

  it('期限切れの JWT を弾く', () => {
    assert.deepEqual(verify(makeToken({ exp: nowSeconds - 120 })), {
      ok: false,
      reason: '期限切れです',
    })
  })

  it('exp が無い JWT を弾く', () => {
    const token = makeToken()
    const [header, , signature] = token.split('.')
    const body = encode({ iss: ISSUER, aud: AUD, email: EMAIL })
    assert.equal(verify(`${header}.${body}.${signature}`).ok, false)
  })

  it('時計ずれ（60 秒）は許容する', () => {
    assert.equal(verify(makeToken({ exp: nowSeconds - 30 })).ok, true)
    assert.equal(verify(makeToken({ nbf: nowSeconds + 30 })).ok, true)
  })

  it('まだ有効でない JWT（nbf が未来）を弾く', () => {
    assert.deepEqual(verify(makeToken({ nbf: nowSeconds + 600 })), {
      ok: false,
      reason: 'まだ有効ではありません',
    })
  })

  it('許可リストにない email を弾く', () => {
    assert.deepEqual(verify(makeToken({ email: 'someone@example.com' })), {
      ok: false,
      reason: '許可されていないユーザーです',
    })
  })

  it('service token（email が無く common_name を持つ）を弾く', () => {
    const result = verify(makeToken({ email: undefined, common_name: 'client-id' }))
    assert.equal(result.ok, false)
    assert.match((result as { reason: string }).reason, /service token/)
  })

  it('JWT の形をしていない文字列を弾く', () => {
    assert.equal(verify('not-a-jwt').ok, false)
    assert.equal(verify('a.b').ok, false)
    assert.equal(verify('!!!.???.###').ok, false)
  })

  it('kid に対応する鍵が無ければ弾く', () => {
    assert.deepEqual(verify(makeToken({}, { kid: 'unknown-kid' })), {
      ok: false,
      reason: 'kid に対応する鍵がありません',
    })
  })
})

describe('createAccessVerifier', () => {
  const config = { team: TEAM, aud: AUD, emails: [EMAIL] }

  it('トークンが無ければ証明書を取りに行かずに弾く', async () => {
    let calls = 0
    const verifier = createAccessVerifier(config, async () => {
      calls += 1
      return KEYS
    })
    const result = await verifier.verify(undefined)
    assert.equal(result.ok, false)
    assert.equal(calls, 0)
  })

  it('証明書は正しい URL から 1 回だけ取り、以後は使い回す', async () => {
    const urls: string[] = []
    const verifier = createAccessVerifier(config, async (url) => {
      urls.push(url)
      return KEYS
    })
    assert.equal(
      (await verifier.verify(makeToken({ exp: nowSeconds + 3600 * 24 * 3650 }))).ok,
      true,
    )
    await verifier.verify(makeToken({ exp: nowSeconds + 3600 * 24 * 3650 }))
    assert.deepEqual(urls, [accessCertsUrl(TEAM)])
  })

  it('未知の kid が来たら取り直す（鍵のローテーション）', async () => {
    let calls = 0
    let clock = 0
    const verifier = createAccessVerifier(
      config,
      async () => {
        calls += 1
        return KEYS
      },
      () => clock,
    )
    await verifier.verify(makeToken())
    assert.equal(calls, 1)
    // 未知の kid の連発では取り直さない（取得の連打を防ぐ）
    await verifier.verify(makeToken({}, { kid: 'unknown' }))
    assert.equal(calls, 1)
    clock += 120_000
    await verifier.verify(makeToken({}, { kid: 'unknown' }))
    assert.equal(calls, 2)
  })

  it('証明書を取れなければ通さない', async () => {
    const verifier = createAccessVerifier(config, async () => {
      throw new Error('HTTP 500')
    })
    const result = await verifier.verify(makeToken())
    assert.equal(result.ok, false)
    assert.match((result as { reason: string }).reason, /証明書/)
  })
})
