import { PRACTICE_MODES, type PracticeMode } from './practice.js'
import { isStage, type Stage } from './types.js'

/**
 * 画面の切り替え（URL のハッシュ）。純関数なので node のテストで確かめる。
 *
 * | ハッシュ | 画面 |
 * |---|---|
 * | `#/`（空も） | 一覧 |
 * | `#/p/<id>`・`#/p/<id>/<stage>` | 編集（段階を省けば課題。なくした段階 `ideas` はアウトラインとして開く） |
 * | `#/guide` | 学習ガイド |
 * | `#/review` | 間違いの振り返り |
 * | `#/practice`（前の URL の `#/practice/list` も） | 練習の入口（種類を選ぶ所と、練習したものの一覧） |
 * | `#/practice/whole`・`#/practice/<番号>` | パラグラフ全体の練習・書いたもの |
 * | `#/practice/topic`・`second-topic`・`support`・`detail`・`conclusion` | 1 つのパーツだけの練習 |
 * | `#/town`・`#/town/<番号>` | エッセイの街・建てている（建てた）家 |
 *
 * id の形はサーバが確かめる（`src/paragraphs/naming.ts`）。ここでは `/` を含まないことだけ見る。
 */

export type Route =
  | { name: 'list' }
  | { name: 'edit'; id: string; stage: Stage }
  | { name: 'guide' }
  | { name: 'review' }
  | { name: 'practice'; mode: PracticeMode }
  | { name: 'practice-home' }
  | { name: 'practice-entry'; id: number }
  | { name: 'town' }
  | { name: 'house'; id: number }
  | { name: 'not-found'; hash: string }

/** パーツの練習の URL の名前（授業の呼び方）。 */
const MODE_PATH: Readonly<Record<PracticeMode, string>> = {
  whole: '/practice/whole',
  topic: '/practice/topic',
  second: '/practice/second-topic',
  reason: '/practice/support',
  example: '/practice/detail',
  conclusion: '/practice/conclusion',
}

export const DEFAULT_STAGE: Stage = 'assignment'

/** なくした段階の古い URL を、今の段階に読み替える（2026-11-09 にアイデアをアウトラインへまとめた）。 */
const RENAMED_STAGES: Readonly<Record<string, Stage>> = { ideas: 'outline' }

export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, '')
  if (path === '' || path === '/') return { name: 'list' }
  if (path === '/guide') return { name: 'guide' }
  if (path === '/review') return { name: 'review' }
  for (const mode of PRACTICE_MODES) {
    if (path === MODE_PATH[mode]) return { name: 'practice', mode }
  }
  if (path === '/practice' || path === '/practice/list') return { name: 'practice-home' }
  const question = /^\/practice\/(\d{1,9})$/.exec(path)
  if (question !== null) return { name: 'practice-entry', id: Number(question[1]) }
  if (path === '/town') return { name: 'town' }
  const house = /^\/town\/(\d{1,9})$/.exec(path)
  if (house !== null) return { name: 'house', id: Number(house[1]) }
  const m = /^\/p\/([^/]+)(?:\/([^/]+))?\/?$/.exec(path)
  if (m !== null) {
    let id: string
    try {
      id = decodeURIComponent(m[1] ?? '')
    } catch {
      return { name: 'not-found', hash }
    }
    const raw = m[2] ?? DEFAULT_STAGE
    const stage = RENAMED_STAGES[raw] ?? raw
    if (id !== '' && !id.includes('/') && isStage(stage)) return { name: 'edit', id, stage }
  }
  return { name: 'not-found', hash }
}

export function routeHash(route: Route): string {
  switch (route.name) {
    case 'list':
      return '#/'
    case 'guide':
      return '#/guide'
    case 'review':
      return '#/review'
    case 'practice':
      return `#${MODE_PATH[route.mode]}`
    case 'practice-home':
      return '#/practice'
    case 'practice-entry':
      return `#/practice/${route.id}`
    case 'town':
      return '#/town'
    case 'house':
      return `#/town/${route.id}`
    case 'edit':
      return `#/p/${encodeURIComponent(route.id)}/${route.stage}`
    case 'not-found':
      return route.hash
  }
}
