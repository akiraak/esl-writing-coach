import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { outlinePrompt } from '../src/shared/outline-prompts.js'
import { ESSAY_MARKED } from './essay-fixture.js'

/** 行番号は 0 始まり（空行も数える）。 */
const OUTLINE = [
  'TS: 制服は義務にすべきではない', // 0 意見
  '\tS: 個性を出せない', // 1 理由
  '\t\tD: 自分で選ぶと自分らしくいられる', // 2 例
  '\tS: お金がかかる', // 3 理由（例なし）
  '\tCS: 制服は選べるようにすべき', // 4 結論
  '\t\t言い方は後で考える', // 5 メモ
].join('\n')

describe('outlinePrompt', () => {
  it('空のマップは、まず意見を書いて役割を付ける', () => {
    const p = outlinePrompt('', -1, 'ja')
    assert.equal(p.mark, null)
    assert.equal(p.role, null)
    assert.match(p.write, /役割「TS」/)
    assert.equal(p.next, null)
    assert.equal(p.generic, false)
    assert.equal(outlinePrompt(' \n\n', -1, 'ja').mark, null)
  })

  it('役割の無い項目はメモ（役割の付け方を案内する）', () => {
    const p = outlinePrompt(OUTLINE, 5, 'ja')
    assert.equal(p.mark, 'memo')
    assert.equal(p.role, null)
    assert.match(p.write, /メモ/)
    assert.match(p.next ?? '', /Alt\+1〜5/)
    // 深さで書いただけの項目も、役割を付けるまではメモ
    assert.equal(outlinePrompt('意見\n\t理由', 0, 'ja').mark, 'memo')
    assert.equal(outlinePrompt('意見\n\t理由', 1, 'ja').mark, 'memo')
  })

  it('意見: 理由が 2 つ未満なら理由を足す、そろって結論が無ければ結論、あれば答えているかを見直す', () => {
    assert.match(outlinePrompt('TS: 制服は不要', 0, 'ja').next ?? '', /理由を足して、役割「S」/)
    assert.match(outlinePrompt('TS: 不要\n\tS: 個性\n\t\tD: x', 0, 'ja').next ?? '', /役割「S」/)
    assert.match(
      outlinePrompt('TS: 不要\n\tS: 個性\n\t\tD: x\n\tS: お金\n\t\tD: y', 0, 'ja').next ?? '',
      /役割「CS」/,
    )
    const full = `${OUTLINE}\n\t\tD: 高い`.split('\n')
    // お金がかかる（3）のすぐ後ろに例を入れる
    const complete = [...full.slice(0, 4), full[6], ...full.slice(4, 6)].join('\n')
    const p = outlinePrompt(complete, 0, 'ja')
    assert.equal(p.mark, 'topic')
    assert.equal(p.role, 'topic')
    assert.match(p.write, /賛成か反対か/)
    assert.match(p.next ?? '', /はっきり答えている/)
  })

  it('理由: 例が無ければ例を足す、あればほかの理由', () => {
    const withExample = outlinePrompt(OUTLINE, 1, 'ja')
    assert.equal(withExample.role, 'reason')
    assert.match(withExample.next ?? '', /ほかの理由/)
    assert.match(outlinePrompt(OUTLINE, 3, 'ja').next ?? '', /たとえば/)
  })

  it('例・結論', () => {
    const example = outlinePrompt(OUTLINE, 2, 'ja')
    assert.equal(example.role, 'example')
    assert.match(example.next ?? '', /具体的/)
    assert.equal(outlinePrompt(OUTLINE, 4, 'ja').role, 'conclusion')
    assert.match(outlinePrompt(OUTLINE, 4, 'ja').write, /言い直す/)
    assert.match(outlinePrompt(OUTLINE, 4, 'ja').next ?? '', /STEP 3/)
  })

  it('仮の中心（字下げ 0 の行が複数）: 全体で足りないものを出す', () => {
    const root = outlinePrompt('メモ\nTS: 意見', -1, 'ja')
    assert.equal(root.mark, null)
    assert.match(root.write, /アウトライン全体/)
    assert.match(root.next ?? '', /役割「S」/)
  })
})

describe('outlinePrompt（英語の UI）', () => {
  it('役割は言語によらず同じで、文は英語', () => {
    for (const line of [-1, 0, 1, 2, 3, 4, 5]) {
      assert.equal(outlinePrompt(OUTLINE, line, 'en').mark, outlinePrompt(OUTLINE, line, 'ja').mark)
    }
    assert.match(outlinePrompt('', -1, 'en').write, /Start by writing/)
    assert.match(outlinePrompt(OUTLINE, 3, 'en').next ?? '', /For example\?/)
    assert.match(outlinePrompt(OUTLINE, 5, 'en').write, /^Note/)
  })
})

describe('outlinePrompt（複数のパラグラフの文章）', () => {
  const at = (line: number, text = ESSAY_MARKED) => outlinePrompt(text, line, 'ja', true)
  const lineOf = (head: string, text = ESSAY_MARKED) =>
    text.split('\n').findIndex((row) => row.trim().startsWith(head))

  it('空のマップは、まずパラグラフの名前を書いて役割「P」', () => {
    const p = at(-1, '')
    assert.equal(p.mark, null)
    assert.match(p.write, /役割「P」/)
    assert.equal(p.generic, true)
  })

  it('中心（課題のテーマ）: パラグラフの数と、パラグラフの足し方', () => {
    const p = at(-1)
    assert.equal(p.mark, null)
    assert.match(p.write, /2 つ/)
    assert.match(p.next ?? '', /役割「P」/)
    assert.match(at(-1, 'Advantage\n\tgood').write, /まだありません/)
  })

  it('P を付けていない項目はメモ（字下げ 0 でも）', () => {
    assert.equal(at(0, 'Advantage\n\tTS: t').mark, 'memo')
  })

  it('パラグラフ: そのパラグラフで足りないものを順に（TS → サポート → detail → 最後なら結論）', () => {
    assert.equal(at(0, 'P: A').mark, 'paragraph')
    assert.equal(at(0, 'P: A').role, null)
    assert.match(at(0, 'P: A').write, /パラグラフの名前/)
    assert.match(at(0, 'P: A').next ?? '', /役割「TS」/)
    assert.match(at(0, 'P: A\n\tS: s').next ?? '', /役割「TS」/)
    assert.match(at(0, 'P: A\n\tTS: t\n\tS: s\n\tD: d').next ?? '', /役割「S」/)
    assert.match(at(0, 'P: A\n\tTS: t\n\tS: s\n\tS: s\n\tD: d').next ?? '', /役割「D」/)
    assert.match(at(0, 'P: A\n\tTS: t\n\tS: s\n\tD: d\n\tS: s\n\tD: d').next ?? '', /役割「CS」/)
    // 最後でないパラグラフには結論を求めない（そろっていれば topic sentence の見直し）
    assert.match(at(lineOf('P: Advantage')).next ?? '', /はっきり示している/)
    // 最後のパラグラフまでそろったら、パラグラフを足すか下書きへ
    assert.match(at(lineOf('P: Disadvantage')).next ?? '', /STEP 3/)
  })

  it('役割つきの項目は、そのパラグラフの中で見る', () => {
    const ts = at(lineOf('TS: Using'))
    assert.equal(ts.role, 'topic')
    assert.match(ts.write, /topic sentence/)
    const support = at(lineOf('S: Contacting'))
    assert.equal(support.role, 'reason')
    assert.match(support.write, /サポート/)
    assert.match(support.next ?? '', /ほかのサポート/)
    assert.equal(at(lineOf('D: if you want to go')).role, 'example')
    assert.equal(at(lineOf('CS:')).role, 'conclusion')
    // detail の無いサポート
    assert.match(at(2, 'P: A\n\tTS: t\n\tS: x\n\tS: y\n\tD: d').next ?? '', /役割「D」/)
    assert.match(at(3, 'P: A\n\tTS: t\n\tS: x\n\tS: y\n\tD: d').next ?? '', /ほかのサポート/)
  })

  it('1 パラグラフの形式でも、P を付けた項目があれば topic sentence・サポートの言葉で出す', () => {
    const p = outlinePrompt('P: A\n\tTS: t\n\tS: s', 1, 'ja')
    assert.equal(p.role, 'topic')
    assert.equal(p.generic, true)
    assert.match(p.write, /topic sentence/)
    assert.equal(outlinePrompt(OUTLINE, 0, 'ja').generic, false)
  })
})
