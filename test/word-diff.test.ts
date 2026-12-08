import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { type DiffPiece, diffWords } from '../src/shared/word-diff.js'

/** 変わった所を [ ] で囲む。 */
const show = (pieces: readonly DiffPiece[]) =>
  pieces.map((p) => (p.changed ? `[${p.text}]` : p.text)).join('')

describe('diffWords', () => {
  it('変わった語・足した語・消した語だけに印を付ける（日本語の語も）', () => {
    const d = diffWords("there are many train, so you don't need 車.", [
      "there are many trains, so you don't need a car.",
    ])
    assert.equal(show(d.before), "there are many [train], so you don't need [車].")
    assert.deepEqual(d.after.map(show), ["there are many [trains], so you don't need [a car]."])
  })

  it('同じ文なら印は無い。大文字と小文字の違いには付ける', () => {
    const same = diffWords('I like it.', ['I like it.'])
    assert.deepEqual(same, {
      before: [{ text: 'I like it.', changed: false }],
      after: [[{ text: 'I like it.', changed: false }]],
    })
    assert.equal(
      show(diffWords('I ate Takoyaki.', ['I ate takoyaki.']).before),
      'I ate [Takoyaki].',
    )
  })

  it('2 つの文に分かれても、つなげて比べて文ごとに返す', () => {
    const d = diffWords('Food is cheep. I ate it.', ['First, food is cheap.', 'I ate it.'])
    assert.equal(show(d.before), '[Food] is [cheep]. I ate it.')
    assert.deepEqual(d.after.map(show), ['[First, food] is [cheap].', 'I ate it.'])
  })

  it('空でもよい', () => {
    assert.deepEqual(diffWords('', ['A.']).after.map(show), ['[A.]'])
    assert.deepEqual(diffWords('A.', []).after, [])
  })
})
