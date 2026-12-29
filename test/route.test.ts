import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { PRACTICE_MODES } from '../src/shared/practice.js'
import { parseRoute, type Route, routeHash } from '../src/shared/route.js'

describe('parseRoute', () => {
  it('空・#/ は一覧、#/guide は学習ガイド、#/review は振り返り', () => {
    assert.deepEqual(parseRoute(''), { name: 'list' })
    assert.deepEqual(parseRoute('#/'), { name: 'list' })
    assert.deepEqual(parseRoute('#/guide'), { name: 'guide' })
    assert.deepEqual(parseRoute('#/review'), { name: 'review' })
    assert.deepEqual(parseRoute('#/practice'), { name: 'practice-home' })
    assert.deepEqual(parseRoute('#/practice/list'), { name: 'practice-home' })
    assert.deepEqual(parseRoute('#/practice/whole'), { name: 'practice', mode: 'whole' })
    assert.deepEqual(parseRoute('#/practice/support'), { name: 'practice', mode: 'reason' })
    assert.deepEqual(parseRoute('#/practice/second-topic'), { name: 'practice', mode: 'second' })
    assert.deepEqual(parseRoute('#/practice/12'), { name: 'practice-entry', id: 12 })
  })

  it('#/p/<id>/<stage> は編集。段階を省けば課題', () => {
    assert.deepEqual(parseRoute('#/p/2026-11-08-a/draft'), {
      name: 'edit',
      id: '2026-11-08-a',
      stage: 'draft',
    })
    assert.deepEqual(parseRoute('#/p/2026-11-08-a'), {
      name: 'edit',
      id: '2026-11-08-a',
      stage: 'assignment',
    })
  })

  it('なくした段階 ideas の古い URL はアウトラインとして開く', () => {
    assert.deepEqual(parseRoute('#/p/2026-11-08-a/ideas'), {
      name: 'edit',
      id: '2026-11-08-a',
      stage: 'outline',
    })
  })

  it('知らない段階・知らないパス・壊れたエスケープは not-found', () => {
    for (const hash of [
      '#/p/2026-11-08-a/notes',
      '#/settings',
      '#/practice/abc',
      '#/p//draft',
      '#/p/%E0%A4%A/draft',
    ]) {
      assert.equal(parseRoute(hash).name, 'not-found', hash)
    }
  })

  it('routeHash と往復する', () => {
    const routes: Route[] = [
      { name: 'list' },
      { name: 'guide' },
      { name: 'review' },
      ...PRACTICE_MODES.map((mode): Route => ({ name: 'practice', mode })),
      { name: 'practice-home' },
      { name: 'practice-entry', id: 3 },
      { name: 'edit', id: '2026-11-08-a', stage: 'outline' },
    ]
    for (const route of routes) assert.deepEqual(parseRoute(routeHash(route)), route)
  })

  it('街と、1 軒の家', () => {
    assert.deepEqual(parseRoute('#/town'), { name: 'town' })
    assert.deepEqual(parseRoute('#/town/12'), { name: 'house', id: 12 })
    assert.equal(parseRoute('#/town/x').name, 'not-found')
    assert.equal(routeHash({ name: 'town' }), '#/town')
    assert.equal(routeHash({ name: 'house', id: 12 }), '#/town/12')
  })
})
