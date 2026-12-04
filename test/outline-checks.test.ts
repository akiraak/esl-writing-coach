import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { CountRange } from '../src/shared/assignment.js'
import { checkOutline } from '../src/shared/outline-checks.js'
import { ESSAY, ESSAY_MARKED } from './essay-fixture.js'

const oks = (text: string) => checkOutline(text, 'ja').map((c) => c.ok)

describe('checkOutline', () => {
  it('型どおりなら全部 ✓（detail は理由の子でも隣でも）', () => {
    assert.deepEqual(
      oks('TS: 意見\n\tS: 理由1\n\t\tD: 例1\n\tS: 理由2\n\t\tD: 例2\n\tCS: まとめ'),
      [true, true, true, true],
    )
    assert.deepEqual(oks('TS: 意見\nS: 理由1\nD: 例1\nS: 理由2\nD: 例2\nCS: まとめ'), [
      true,
      true,
      true,
      true,
    ])
  })

  it('空なら全部 !（意見に役割を付けるよう促す）', () => {
    const checks = checkOutline('', 'ja')
    assert.deepEqual(
      checks.map((c) => c.ok),
      [false, false, false, false],
    )
    assert.equal(checks[0]?.detail, '意見の項目に、役割「TS」を付けよう。')
  })

  it('役割を付けていない項目（メモ）は数えない', () => {
    // 深さで書いた今までのアウトラインは、全部メモ
    assert.deepEqual(oks('意見\n\t理由1\n\t\t例1\n\t理由2\n\t\t例2\n\t結論: まとめ'), [
      false,
      false,
      false,
      false,
    ])
    // メモが混じっていても、役割を付けた項目だけで見る
    assert.deepEqual(
      oks('メモ\nTS: 意見\n\tS: a\n\t\t考えかけ\n\t\tD: x\n\tS: b\n\t\tD: y\nCS: c\n後で'),
      [true, true, true, true],
    )
  })

  it('理由が 1 つ・4 つなら理由の数が !', () => {
    assert.equal(checkOutline('TS: 意見\n\tS: 理由\n\t\tD: 例', 'ja')[1]?.ok, false)
    assert.match(checkOutline('TS: 意見\nS: a\nS: b\nS: c\nS: d', 'ja')[1]?.detail ?? '', /4 つ/)
  })

  it('例の無い理由の名前を出す（結論の前の理由も）', () => {
    const checks = checkOutline('TS: 意見\nS: 理由A\nD: 例\nS: 理由B\nS: 理由C\nCS: 結論', 'ja')
    assert.equal(checks[2]?.ok, false)
    assert.equal(checks[2]?.detail, '例・詳細の無い理由: 理由B / 理由C')
  })

  it('意見が複数・結論が無いとき', () => {
    const checks = checkOutline('TS: 意見A\n\tS: 理由\nTS: 意見B', 'ja')
    assert.equal(checks[0]?.ok, false)
    assert.match(checks[0]?.detail ?? '', /2 つ/)
    assert.equal(checks[3]?.ok, false)
  })
})

describe('checkOutline（英語の UI）', () => {
  it('ok は言語によらず同じで、文は英語', () => {
    const text = 'TS: 意見\nS: 理由A\nD: 例\nS: 理由B\nCS: 結論'
    assert.deepEqual(
      checkOutline(text, 'en').map((c) => c.ok),
      checkOutline(text, 'ja').map((c) => c.ok),
    )
    const checks = checkOutline(text, 'en')
    assert.equal(checks[1]?.label, '2–3 reasons')
    assert.equal(checks[2]?.detail, 'Reasons without an example: 理由B')
    assert.equal(
      checkOutline('TS: 意見\nS: a', 'en')[1]?.detail.startsWith('1 reason so far.'),
      true,
    )
  })
})

describe('checkOutline（複数のパラグラフの文章）', () => {
  const two: CountRange = { min: 2, max: 2 }
  const multi = (text: string, range = two) => checkOutline(text, 'ja', range)

  it('実物（役割を付けた形）は全部 ✓（パラグラフの数・TS・サポート・detail・最後に結論）', () => {
    const checks = multi(ESSAY_MARKED)
    assert.deepEqual(
      checks.map((c) => c.ok),
      [true, true, true, true, true],
    )
    assert.match(checks[0]?.label ?? '', /2 パラグラフ/)
  })

  it('パラグラフ数の指定が無い・1 なら、4 つのチェック（P の下の項目も一緒に数える）', () => {
    assert.equal(checkOutline(ESSAY_MARKED, 'ja').length, 4)
    assert.equal(checkOutline(ESSAY_MARKED, 'ja', { min: 1, max: 1 }).length, 4)
  })

  it('P を付けていなければ、パラグラフは 0（今までの書き方のままの実物）', () => {
    const checks = multi(ESSAY)
    assert.equal(checks[0]?.ok, false)
    assert.match(checks[0]?.detail ?? '', /今は 0 つ.*役割「P」/)
    assert.equal(checks[1]?.detail, 'まずパラグラフの項目を書いて、役割「P」を付けよう。')
  })

  it('パラグラフの過不足（幅の指定も）', () => {
    const three = `${ESSAY_MARKED}\nP: More\n\tTS: t`
    assert.match(multi(three)[0]?.detail ?? '', /多く/)
    assert.equal(multi(three, { min: 2, max: 3 })[0]?.ok, true)
    assert.equal(multi(three, { min: 4, max: null })[0]?.ok, false)
    assert.match(multi(three, { min: 4, max: null })[0]?.label ?? '', /4 パラグラフ以上/)
  })

  it('topic sentence の無いパラグラフ・サポートの数を、どのパラグラフかと一緒に出す', () => {
    const text = 'P: Good\n\tS: a\n\tD: x\nP: Bad\n\tTS: t\n\tS: a\n\tD: x\n\tS: b\n\tD: y\n\tCS: c'
    const checks = multi(text)
    assert.equal(checks[1]?.ok, false)
    assert.match(checks[1]?.detail ?? '', /パラグラフ 1（Good）/)
    assert.doesNotMatch(checks[1]?.detail ?? '', /Bad/)
    assert.equal(checks[2]?.ok, false)
    assert.match(checks[2]?.detail ?? '', /パラグラフ 1（Good） は 1 つ/)
    assert.doesNotMatch(checks[2]?.detail ?? '', /Bad/)
  })

  it('detail の無いサポートを、パラグラフの番号と一緒に出す', () => {
    const text = 'P: A\n\tTS: t\n\tS: a\n\tD: x\n\tS: b\nP: B\n\tTS: t\n\tS: c\n\tS: d\n\tD: y'
    const checks = multi(text)
    assert.equal(checks[3]?.ok, false)
    assert.equal(checks[3]?.detail, 'detail・例の無いサポート: パラグラフ 1: b / パラグラフ 2: c')
  })

  it('結論は最後のパラグラフにだけ求める', () => {
    const withoutLast = ESSAY_MARKED.split('\n').slice(0, -1).join('\n')
    assert.equal(multi(withoutLast)[4]?.ok, false)
    // 最初のパラグラフにだけあっても ✓ にならない
    assert.equal(multi('P: A\n\tTS: t\n\tCS: c\nP: B\n\tTS: t')[4]?.ok, false)
  })

  it('空なら全部 !', () => {
    assert.deepEqual(
      multi('').map((c) => c.ok),
      [false, false, false, false, false],
    )
  })

  it('英語の UI', () => {
    const checks = checkOutline('P: A\n\tTS: t', 'en', two)
    assert.equal(checks[0]?.label, 'Number of paragraphs (assignment: 2 paragraphs)')
    assert.match(checks[0]?.detail ?? '', /^1 paragraph so far/)
  })
})
