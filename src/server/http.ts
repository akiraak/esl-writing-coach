import type { IncomingMessage, ServerResponse } from 'node:http'

/** JSON の API に共通の部品（本文を読む・返す・エラー）。 */

/** 受け取る本文の上限（パラグラフ 1 つには十分）。 */
export const MAX_BODY_BYTES = 1024 * 1024

export class HttpError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const json = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  })
  res.end(json)
}

export async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buffer = chunk as Buffer
    size += buffer.length
    if (size > MAX_BODY_BYTES) throw new HttpError(413, 'too_large', '本文が大きすぎます')
    chunks.push(buffer)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new HttpError(400, 'bad_json', 'JSON として読めません')
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 文字列の項目（無ければ空）。文字列でない・長すぎるときは 400 `bad_<名前>`。 */
export function stringField(body: unknown, name: string, max: number): string {
  const value = isRecord(body) ? body[name] : undefined
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string' || value.length > max) {
    throw new HttpError(400, `bad_${name}`, `${name} が不正です`)
  }
  return value
}
