import assert from 'node:assert/strict'
import { request, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, before, describe, it } from 'node:test'
import { openDatabase } from '../src/paragraphs/database.js'
import { createParagraphStore } from '../src/paragraphs/store.js'
import { createAppHandler, listen } from '../src/server/server.js'

/** 公開モードのサーバ。Host を変えて送るので `fetch` ではなく `node:http` で叩く。 */
const HOST = 'app.example.com'
let server: Server
let port: number

function get(
  path: string,
  headers: Record<string, string>,
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, headers }, (res) => {
      let body = ''
      res.on('data', (chunk) => {
        body += chunk
      })
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body }))
    })
    req.on('error', reject)
    req.end()
  })
}

before(async () => {
  const store = createParagraphStore(openDatabase(':memory:'))
  let handler: ReturnType<typeof createAppHandler> | null = null
  server = await listen((req, res) => handler?.(req, res), 0, '127.0.0.1')
  port = (server.address() as AddressInfo).port
  handler = createAppHandler({
    port,
    store,
    webDir: 'web',
    bundleDir: 'web',
    publicMode: {
      host: HOST,
      verifier: {
        verify: async (token) =>
          token === 'good'
            ? { ok: true, email: 'a@example.com' }
            : { ok: false, reason: '秘密の理由' },
      },
    },
  })
})
after(() => server.close())

describe('公開モードのサーバ', () => {
  it('公開の名前では、画面も API もログインが要る。断った理由は外に出さない', async () => {
    for (const path of ['/', '/style.css', '/api/paragraphs', '/none']) {
      const tries: Record<string, string>[] = [
        { host: HOST },
        { host: HOST, 'cf-access-jwt-assertion': 'bad' },
      ]
      for (const headers of tries) {
        const res = await get(path, headers)
        assert.equal(res.status, 403, path)
        assert.doesNotMatch(res.body, /秘密/)
      }
    }
  })

  it('ログインしていれば開ける', async () => {
    const headers = { host: HOST, 'cf-access-jwt-assertion': 'good' }
    assert.equal((await get('/', headers)).status, 200)
    assert.equal((await get('/api/paragraphs', headers)).status, 200)
  })

  it('コンテナの中の確認（ループバックとローカルの名前）はログインなしで通る', async () => {
    assert.equal((await get('/api/paragraphs', { host: `127.0.0.1:${port}` })).status, 200)
  })
})
