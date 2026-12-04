import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  countParagraphs,
  countSentences,
  countWords,
  hasJapanese,
  splitParagraphs,
  splitSentences,
  splitSentencesByParagraph,
} from '../src/shared/counting.js'

describe('countWords', () => {
  it('英単語を数える。短縮形・ハイフン・小数は 1 語', () => {
    assert.equal(countWords(''), 0)
    assert.equal(countWords('In my opinion, students should not wear uniforms.'), 8)
    assert.equal(countWords("I don't think it's well-known."), 5)
    assert.equal(countWords('It costs 3.5 times more.'), 5)
    assert.equal(countWords('First,second'), 2)
    assert.equal(countWords('It costs 50,000 yen.'), 4)
  })
})

describe('countSentences', () => {
  it('句点・感嘆符・疑問符で区切る', () => {
    assert.equal(countSentences(''), 0)
    assert.equal(countSentences('   '), 0)
    assert.equal(countSentences('I agree. Uniforms are useful! Are they cheap?'), 3)
  })

  it('最後に句点の無い文も 1 文', () => {
    assert.equal(countSentences('I agree. Uniforms are'), 2)
  })

  it('引用符・括弧が続いても終わり。連続した記号は 1 つ', () => {
    assert.equal(countSentences('He said "No." Then he left.'), 2)
    assert.equal(countSentences('Really?! I think so (mostly.) Yes.'), 3)
    assert.equal(countSentences('Wait... It is fine.'), 2)
  })

  it('小数と、空白の無い句点は終わりにしない', () => {
    assert.equal(countSentences('It costs 3.5 times more. That is a lot.'), 2)
    assert.equal(countSentences('See example.com for details.'), 1)
  })

  it('敬称は終わりにしない', () => {
    assert.equal(countSentences('Mr. Smith and Dr. Brown agree. They are teachers.'), 2)
  })

  it('etc. や e.g. は次が大文字か本文の終わりのときだけ終わり', () => {
    assert.equal(countSentences('We need pens, paper, etc. and more.'), 1)
    assert.equal(countSentences('We need pens, paper, etc. Students buy them.'), 2)
    assert.equal(countSentences('Some items, e.g. bags, are costly.'), 1)
    assert.equal(countSentences('We need pens, paper, etc.'), 1)
  })

  it('記号だけの切れ端は数えない', () => {
    assert.equal(countSentences('I agree. . !'), 1)
  })
})

describe('splitSentences', () => {
  it('文数と同じ切り方で分け、前後の空白を落とす', () => {
    const text = '  I agree.  Mr. Sato said "No!" We need pens, etc. and more.\nlast one'
    assert.deepEqual(splitSentences(text), [
      'I agree.',
      'Mr. Sato said "No!"',
      'We need pens, etc. and more.',
      'last one',
    ])
    assert.equal(countSentences(text), 4)
  })

  it('記号だけの切れ端は入れない。空なら空', () => {
    assert.deepEqual(splitSentences('I agree. . !'), ['I agree.'])
    assert.deepEqual(splitSentences(' \n'), [])
  })
})

describe('hasJapanese', () => {
  it('ひらがな・カタカナ・漢字があれば true', () => {
    assert.equal(hasJapanese('I think uniforms are good.'), false)
    assert.equal(hasJapanese('I think 制服 is good.'), true)
    assert.equal(hasJapanese('I like ラーメン.'), true)
    assert.equal(hasJapanese('とても good.'), true)
    assert.equal(hasJapanese('Café naïve — “quotes”'), false)
  })
})

describe('パラグラフ（空行で区切る）', () => {
  it('空行で区切った塊がパラグラフ。空白だけの行・続けた空行・CRLF も区切りになる', () => {
    assert.equal(countParagraphs(''), 0)
    assert.equal(countParagraphs(' \n\n '), 0)
    assert.equal(countParagraphs('One paragraph.\nStill the same.'), 1)
    assert.deepEqual(splitParagraphs('First.\nSame.\n\n\nSecond.\r\n \r\nThird.  \n'), [
      'First.\nSame.',
      'Second.',
      'Third.',
    ])
    assert.equal(countParagraphs('  Indented first.\n\n  Indented second.'), 2)
  })

  it('文はパラグラフごとに数える（句点の無いパラグラフの終わりが、次のパラグラフとつながらない）', () => {
    const text = 'Smartphones have advantages. We can call friends\n\nHowever, they waste time.'
    assert.equal(countSentences(text), 3)
    assert.deepEqual(splitSentencesByParagraph(text), [
      ['Smartphones have advantages.', 'We can call friends'],
      ['However, they waste time.'],
    ])
    assert.deepEqual(splitSentences(text), [
      'Smartphones have advantages.',
      'We can call friends',
      'However, they waste time.',
    ])
  })

  it('1 つのパラグラフの中の改行は、文の切れ目にしない（今までどおり）', () => {
    assert.equal(countSentences('I agree with\nthis idea. It is good.'), 2)
  })

  it('文の無いパラグラフ（記号だけ）は入れない', () => {
    assert.deepEqual(splitSentencesByParagraph('A.\n\n---\n\nB.'), [['A.'], ['B.']])
  })
})
