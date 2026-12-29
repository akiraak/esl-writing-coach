/**
 * リクエストの安全チェック（project-manager の `app/src/guard.ts` にならう）。
 *
 * サーバは 127.0.0.1 で待ち受けるが、利用者のブラウザで開いた別のサイトからも
 * `http://127.0.0.1:3016/api/...` にリクエストは送れてしまう。このアプリは認証を付けずに
 * データ（DB）へ書き込むので、次を守る。
 *
 * - **Host** が `127.0.0.1` / `localhost` / `esl-writing.localhost`（とこのポート）のときだけ受ける（DNS rebinding 対策）
 * - **Origin** が付いていれば、同じ名前・ポートのときだけ受ける
 * - 書き込み（GET / HEAD 以外）は **`X-ESL-Request: 1` と `Content-Type: application/json`** を必須にする。
 *   別のオリジンのページは事前確認（CORS preflight）なしにこのヘッダを付けられず、こちらは CORS を許さないので送れない
 *
 * 公開モード（`docs/plans/archive/publish-g3plus.md`）では、公開の名前（`https://<名前>`）も受ける。そのときは Cloudflare Access の
 * JWT が必須（`needsLogin`）。免除するのは、ループバックからローカルの名前で来たものだけ。
 */

/**
 * アプリを開ける名前（Host のポートの前の部分）。`esl-writing.localhost` は覚えやすい名前で開くため。
 * `*.localhost` はブラウザが DNS を引かずに自分の PC に向けるので、外のサイトがこの名前を
 * 自分のサーバに向けることはできず、DNS rebinding への備えは保てる。
 */
export const LOOPBACK_NAMES = ['127.0.0.1', 'localhost', 'esl-writing.localhost'] as const

/** 画面で案内する開き方。 */
export const FRIENDLY_NAME = 'esl-writing.localhost'

/** 書き込みに必須のヘッダ（ブラウザ側の `src/browser/api.ts` が付ける）。 */
export const REQUEST_HEADER = 'x-esl-request'

export function allowedHosts(port: number): Set<string> {
  return new Set(LOOPBACK_NAMES.map((name) => `${name}:${port}`))
}

export interface GuardInput {
  method: string
  host: string | undefined
  origin: string | undefined
  contentType: string | undefined
  requestHeader: string | undefined
}

export interface GuardRejection {
  status: 403
  error: string
}

/** 通してよければ null、断るなら理由。 */
export function checkRequest(
  input: GuardInput,
  port: number,
  publicHost: string | null = null,
): GuardRejection | null {
  const host = input.host?.toLowerCase()
  const hosts = allowedHosts(port)
  const isPublic = publicHost !== null && host === publicHost
  if (host === undefined || !(isPublic || hosts.has(host))) {
    return { status: 403, error: 'Host が許可されていません' }
  }
  if (input.origin !== undefined) {
    const origin = input.origin.toLowerCase()
    const m = /^http:\/\/([^/]+)$/.exec(origin)
    const same = isPublic ? origin === `https://${publicHost}` : hosts.has(m?.[1] ?? '')
    if (!same) {
      return { status: 403, error: 'Origin が許可されていません' }
    }
  }
  if (input.method !== 'GET' && input.method !== 'HEAD') {
    const json = (input.contentType ?? '').toLowerCase().startsWith('application/json')
    if (input.requestHeader !== '1' || !json) {
      return { status: 403, error: '書き込みには X-ESL-Request: 1 と JSON が必要です' }
    }
  }
  return null
}

const LOOPBACK_ADDRESS = /^(::ffff:)?127\.|^::1$/

/** ログイン（JWT）が要るか。接続元がループバックで、Host もローカルの名前のときだけ要らない。 */
export function needsLogin(
  host: string | undefined,
  remoteAddress: string | undefined,
  port: number,
): boolean {
  const local = allowedHosts(port).has(host?.toLowerCase() ?? '')
  return !(local && LOOPBACK_ADDRESS.test(remoteAddress ?? ''))
}

/** 画面の応答に付ける CSP。スクリプト・スタイルは自分のオリジンのファイルだけ（インラインは使わない）。 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')
