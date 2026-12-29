import { createPublicKey, verify as cryptoVerify } from 'node:crypto'
import { describeError } from '../log.js'

/**
 * Cloudflare Access の JWT（`Cf-Access-Jwt-Assertion` ヘッダ）のアプリ側検証。
 *
 * CF Access はエッジで認証済みのリクエストにこの JWT を付けて origin に渡す。
 * アプリ側でも署名・iss・aud・期限・email を検証することで、CF 側の設定事故
 * （Application の当て忘れ・ポリシー誤り）があっても本文に到達できない二重の壁になる。
 * 使うのは自分だけなので、許すメールアドレスは設定した人だけ（`docs/plans/archive/publish-g3plus.md`）。
 *
 * daily-note の `src/web/access-jwt.ts` から移した（元は discord-manager）。
 * **service token（`common_name`）は受け付けない** — このアプリはブラウザからしか使わない。
 *
 * 依存を増やさないため jose 等は使わず、`node:crypto` で RS256 を検証する。
 */

export interface AccessConfig {
  /** Cloudflare Zero Trust のチーム名（`<team>.cloudflareaccess.com`）。 */
  team: string
  /** Access Application の AUD タグ。 */
  aud: string
  /** 許可するメールアドレス（大文字小文字は区別しない）。 */
  emails: string[]
}

export function accessIssuer(team: string): string {
  return `https://${team}.cloudflareaccess.com`
}

export function accessCertsUrl(team: string): string {
  return `${accessIssuer(team)}/cdn-cgi/access/certs`
}

/** JWKS の鍵 1 つ（使うフィールドだけの最小 JWK）。 */
export interface AccessJwk {
  kid?: string
  kty?: string
  alg?: string
  use?: string
  /** RSA の modulus / exponent（base64url）。 */
  n?: string
  e?: string
  [key: string]: unknown
}

export type VerifyResult = { ok: true; email: string } | { ok: false; reason: string }

/** 時計ずれの許容（秒）。 */
const CLOCK_SKEW_SECONDS = 60

function parseJsonPart(part: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'))
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

/** 署名検証の前に kid だけ覗く（証明書キャッシュの更新判断用）。 */
export function peekKid(token: string): string | undefined {
  const headerPart = token.split('.')[0]
  if (headerPart === undefined) return undefined
  const header = parseJsonPart(headerPart)
  const kid = header?.['kid']
  return typeof kid === 'string' ? kid : undefined
}

export interface VerifyAccessJwtParams {
  token: string
  keys: AccessJwk[]
  issuer: string
  aud: string
  emails: string[]
  now?: Date
}

/** JWT を検証する。純関数（ネットワークを触らない。鍵は呼び出し側が渡す）。 */
export function verifyAccessJwt(params: VerifyAccessJwtParams): VerifyResult {
  const parts = params.token.split('.')
  if (parts.length !== 3) return { ok: false, reason: 'JWT の形式ではありません' }
  const [headerPart, payloadPart, signaturePart] = parts as [string, string, string]

  const header = parseJsonPart(headerPart)
  if (header === null) return { ok: false, reason: 'JWT ヘッダが読めません' }
  // alg は RS256 のみ受け付ける（alg=none / アルゴリズム混同攻撃対策）
  if (header['alg'] !== 'RS256') {
    return { ok: false, reason: `未対応の alg です: ${String(header['alg'])}` }
  }
  const kid = typeof header['kid'] === 'string' ? header['kid'] : undefined

  const payload = parseJsonPart(payloadPart)
  if (payload === null) return { ok: false, reason: 'JWT ペイロードが読めません' }

  const signature = Buffer.from(signaturePart, 'base64url')
  const signingInput = Buffer.from(`${headerPart}.${payloadPart}`, 'utf8')

  // kid が分かればその鍵だけ、無ければ全鍵を試す
  const candidates = params.keys.filter((key) => kid === undefined || key.kid === kid)
  if (candidates.length === 0) return { ok: false, reason: 'kid に対応する鍵がありません' }

  let verified = false
  for (const jwk of candidates) {
    try {
      const key = createPublicKey({ key: jwk, format: 'jwk' })
      if (cryptoVerify('sha256', signingInput, key, signature)) {
        verified = true
        break
      }
    } catch {
      // 壊れた鍵はスキップして次を試す
    }
  }
  if (!verified) return { ok: false, reason: '署名が検証できません' }

  const nowSeconds = Math.floor((params.now ?? new Date()).getTime() / 1000)
  if (payload['iss'] !== params.issuer) return { ok: false, reason: 'iss が一致しません' }

  const audClaim = payload['aud']
  const audOk = Array.isArray(audClaim) ? audClaim.includes(params.aud) : audClaim === params.aud
  if (!audOk) return { ok: false, reason: 'aud が一致しません' }

  const exp = payload['exp']
  if (typeof exp !== 'number' || nowSeconds > exp + CLOCK_SKEW_SECONDS) {
    return { ok: false, reason: '期限切れです' }
  }
  const nbf = payload['nbf']
  if (typeof nbf === 'number' && nowSeconds < nbf - CLOCK_SKEW_SECONDS) {
    return { ok: false, reason: 'まだ有効ではありません' }
  }

  // service token の JWT は email を持たず common_name を持つ。このアプリでは常に拒否する
  const email = payload['email']
  if (typeof email !== 'string' || email === '') {
    return { ok: false, reason: 'email がありません（service token は受け付けません）' }
  }
  const allowed = params.emails.map((entry) => entry.toLowerCase())
  if (!allowed.includes(email.toLowerCase())) {
    return { ok: false, reason: '許可されていないユーザーです' }
  }
  return { ok: true, email }
}

export interface AccessVerifier {
  verify(token: string | undefined): Promise<VerifyResult>
}

export type FetchCerts = (url: string) => Promise<AccessJwk[]>

async function defaultFetchCerts(url: string): Promise<AccessJwk[]> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const body = (await response.json()) as { keys?: AccessJwk[] }
  return body.keys ?? []
}

/** 証明書の再取得を連発しない最短間隔。 */
const MIN_FETCH_INTERVAL_MS = 60_000

/**
 * 証明書（JWKS）のキャッシュ付き検証器。
 * 鍵のローテーションには「未知の kid が来たら取り直す」で追随する。
 */
export function createAccessVerifier(
  config: AccessConfig,
  fetchCerts: FetchCerts = defaultFetchCerts,
  nowMs: () => number = Date.now,
): AccessVerifier {
  const issuer = accessIssuer(config.team)
  const certsUrl = accessCertsUrl(config.team)
  let keys: AccessJwk[] = []
  let lastFetchMs = 0

  const ensureKeys = async (kid: string | undefined): Promise<void> => {
    const hasKid = kid !== undefined && keys.some((key) => key.kid === kid)
    if (keys.length > 0 && (kid === undefined || hasKid)) return
    // 未知の kid の連発（bogus トークンのスパム）で取得を連打しない
    const now = nowMs()
    if (keys.length > 0 && now - lastFetchMs < MIN_FETCH_INTERVAL_MS) return
    lastFetchMs = now
    keys = await fetchCerts(certsUrl)
  }

  return {
    async verify(token) {
      if (token === undefined || token === '') {
        return { ok: false, reason: 'Cf-Access-Jwt-Assertion がありません' }
      }
      try {
        await ensureKeys(peekKid(token))
      } catch (error) {
        return { ok: false, reason: `Access の証明書を取得できません: ${describeError(error)}` }
      }
      return verifyAccessJwt({
        token,
        keys,
        issuer,
        aud: config.aud,
        emails: config.emails,
      })
    },
  }
}
