import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { addIdea, hasIdea } from '../src/shared/outline-ideas.js'
import { readOutline } from '../src/shared/outline-roles.js'

const lines = (...rows: string[]) => rows.join('\n')
const idea = {
  opinion: '制服は必要だ',
  reason: '朝の時間が減らない',
  examples: ['服選びに 10 分', '寝坊した日'],
}

describe('addIdea（AI の候補をアウトラインに足す）', () => {
  it('空なら意見を中心に書いてから、理由と例を足す', () => {
    assert.deepEqual(addIdea('', -1, idea), {
      text: lines('制服は必要だ', '\t朝の時間が減らない', '\t\t服選びに 10 分', '\t\t寝坊した日'),
      line: 1,
    })
  })

  it('空の複数のパラグラフの文章では、意見は書かない（中心は課題のテーマ）', () => {
    assert.deepEqual(addIdea('', -1, { ...idea, examples: ['例'] }, true), {
      text: lines('朝の時間が減らない', '\t例'),
      line: 0,
    })
  })

  it('意見の無い候補でも足せる', () => {
    assert.equal(addIdea('', -1, { ...idea, opinion: '', examples: [] })?.text, idea.reason)
  })

  it('中心の子の最後に足す。選んでいる理由の中には入れない', () => {
    const text = lines('TS: 意見', '\tS: 安い', '\t\tD: 値段')
    const edit = addIdea(text, 2, { ...idea, examples: ['例'] })
    assert.deepEqual(edit, { text: lines(text, '\t朝の時間が減らない', '\t\t例'), line: 3 })
  })

  it('結論（CS）があれば、その前に例ごと入れる', () => {
    const edit = addIdea(lines('TS: 意見', '\tS: 安い', '\tCS: まとめ', '\t調べること'), 0, idea)
    assert.deepEqual(edit, {
      text: lines(
        'TS: 意見',
        '\tS: 安い',
        '\t朝の時間が減らない',
        '\t\t服選びに 10 分',
        '\t\t寝坊した日',
        '\tCS: まとめ',
        '\t調べること',
      ),
      line: 2,
    })
  })

  it('字下げ 0 の行が並ぶとき（仮の中心）も、結論の前に入れる', () => {
    const edit = addIdea(lines('TS: 意見', 'S: 安い', 'CS: まとめ'), 1, {
      ...idea,
      examples: ['例'],
    })
    assert.equal(edit?.text, lines('TS: 意見', 'S: 安い', idea.reason, '\t例', 'CS: まとめ'))
    assert.equal(edit?.line, 2)
  })

  it('パラグラフ（P）の中を選んでいれば、そのパラグラフの結論の前に入れる', () => {
    const text = lines('P: 1 つ目', '\tTS: a', '\tS: b', '\tCS: c', 'P: 2 つ目', '\tTS: d')
    const inside = addIdea(text, 2, { ...idea, examples: [] }, true)
    assert.equal(inside?.line, 3)
    assert.equal(
      inside?.text,
      lines(
        'P: 1 つ目',
        '\tTS: a',
        '\tS: b',
        `\t${idea.reason}`,
        '\tCS: c',
        'P: 2 つ目',
        '\tTS: d',
      ),
    )
    const itself = addIdea(text, 4, { ...idea, examples: [] }, true)
    assert.equal(itself?.text, lines(text, `\t${idea.reason}`))
  })

  it('複数のパラグラフで中心を選んでいれば、字下げ 0 の項目になる', () => {
    const text = lines('P: 1 つ目', '\tTS: a')
    assert.equal(addIdea(text, -1, { ...idea, examples: [] }, true)?.text, lines(text, idea.reason))
  })

  it('字下げの幅と記号は、まわりに倣う。最後の改行も残す', () => {
    const edit = addIdea('意見\n  - 安い\n', 0, { ...idea, examples: ['例'] })
    assert.equal(edit?.text, `意見\n  - 安い\n  - ${idea.reason}\n    - 例\n`)
  })

  it('足した項目はメモ。候補の頭の印・記号・改行は、項目の形を壊さない', () => {
    const edit = addIdea('TS: 意見', 0, {
      opinion: '',
      reason: 'S: 安くて\n丈夫\\',
      examples: ['- D: 3 年着た', '  '],
    })
    assert.equal(edit?.text, lines('TS: 意見', '\t安くて 丈夫', '\t\t3 年着た'))
    assert.deepEqual([...readOutline(edit?.text ?? '').roles.keys()], [0])
  })

  it('理由が空なら足さない', () => {
    assert.equal(addIdea('意見', 0, { ...idea, reason: ' ' }), null)
  })
})

describe('hasIdea（もう足してあるか）', () => {
  it('足した直後も、役割を付けたあとも、ある。言葉を直したら無い', () => {
    const text = addIdea('', -1, idea)?.text ?? ''
    assert.equal(hasIdea(text, idea.reason), true)
    assert.equal(hasIdea(text.replace('\t朝', '\tS: 朝'), idea.reason), true)
    assert.equal(hasIdea(text.replace('減らない', '増える'), idea.reason), false)
    assert.equal(hasIdea('', idea.reason), false)
  })
})
