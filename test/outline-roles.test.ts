import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  bareReasons,
  canSetRole,
  countReasons,
  outlineRoles,
  parseMark,
  readOutline,
  renameContent,
  setRole,
  usesClassTerms,
} from '../src/shared/outline-roles.js'
import { ESSAY, ESSAY_MARKED, ESSAY_ORIGINAL } from './essay-fixture.js'

const brief = (text: string) =>
  outlineRoles(text).map((i) => `${i.role}${i.number ?? ''}:${i.level}:${i.label}`)

describe('役割は項目に付けた印だけで決まる', () => {
  it('TS / S / D / CS の印が役割。サポートの番号は並び順', () => {
    const text = [
      'TS: 制服は義務にすべきではない',
      '\tS: 個性を出せない',
      '\t\tD: 自分で服を選ぶ',
      '\tS: お金がかかる',
      '\tCS: 選べるようにすべき',
    ].join('\n')
    assert.deepEqual(brief(text), [
      'topic:0:制服は義務にすべきではない',
      'reason1:1:個性を出せない',
      'example:2:自分で服を選ぶ',
      'reason2:1:お金がかかる',
      'conclusion:0:選べるようにすべき',
    ])
    assert.equal(countReasons(text), 2)
  })

  it('印の無い項目はメモ（役割なし。深さや名前からは決めない）', () => {
    const text = '意見\n\t理由\n\t\t例\n\t結論: まとめ\n\tConclusion'
    assert.deepEqual(outlineRoles(text), [])
    assert.equal(readOutline(text).roles.size, 0)
    assert.equal(countReasons(text), 0)
  })

  it('印は大文字で `:` が要る。タグだけの名前・語・小文字はメモ', () => {
    for (const label of ['S1', 'TS', 'Support: x', 'Example: x', 'ts: x', 's: x', 'Searching x']) {
      assert.equal(parseMark(label), null, label)
    }
    assert.deepEqual(parseMark('S: x'), { mark: 'reason', content: 'x' })
    assert.deepEqual(parseMark('S1: x'), { mark: 'reason', content: 'x' })
    assert.deepEqual(parseMark(' TS ： x '), { mark: 'topic', content: 'x' })
    assert.deepEqual(parseMark('P: Advantage'), { mark: 'paragraph', content: 'Advantage' })
    assert.deepEqual(parseMark('CS:'), { mark: 'conclusion', content: '' })
    assert.deepEqual(parseMark('D: a\nb'), { mark: 'example', content: 'a\nb' })
  })

  it('深さは関係ない（detail はサポートの子でも隣でも。メモの下の項目も読む）', () => {
    const nested = 'TS: t\n\tS: a\n\t\tD: x'
    const beside = 'TS: t\nS: a\nD: x'
    const underMemo = 'メモ\n\tTS: t\n\t考えかけ\n\t\tS: a\n\t\t\tまだ\n\t\t\t\tD: x'
    for (const text of [nested, beside, underMemo]) {
      assert.deepEqual(brief(text), ['topic:0:t', 'reason1:1:a', 'example:2:x'], text)
    }
  })

  it('書いてある番号は使わない（並び順で振る）', () => {
    assert.deepEqual(brief('S2: a\nS9: b'), ['reason1:1:a', 'reason2:1:b'])
  })

  it('本文の行を持つ。空・空行だけなら何も無い', () => {
    assert.deepEqual(
      outlineRoles('TS: 意見\n\n  S: 理由').map((i) => i.line),
      [0, 2],
    )
    assert.deepEqual(outlineRoles(''), [])
    assert.deepEqual(outlineRoles('\n \n'), [])
  })
})

describe('パラグラフ（P を付けた項目）', () => {
  const groups = (text: string) => {
    const reading = readOutline(text, true)
    return {
      loose: reading.loose.map((i) => `${i.role}${i.number ?? ''}`),
      paragraphs: reading.paragraphs.map((p) => ({
        name: p.name,
        items: p.items.map((i) => `${i.role}${i.number ?? ''}`),
      })),
    }
  }

  it('実物（役割を付けた形）: パラグラフ 2 つ、TS・サポート 2 つ・detail 2 つ、最後に結論', () => {
    assert.deepEqual(groups(ESSAY_MARKED), {
      loose: [],
      paragraphs: [
        { name: 'Advantage', items: ['topic', 'reason1', 'example', 'reason2', 'example'] },
        {
          name: 'Disadvantage',
          items: ['topic', 'reason1', 'example', 'reason2', 'example', 'conclusion'],
        },
      ],
    })
    const [first, second] = readOutline(ESSAY_MARKED, true).paragraphs
    assert.equal(first?.items[0]?.label, 'Using Smartphone has several advantages.')
    assert.equal(first?.line, 0)
    assert.equal(second?.number, 2)
  })

  it('P の下（子孫）の項目がそのパラグラフに属する。サポートの番号はパラグラフごと', () => {
    assert.deepEqual(groups('P: A\n\tTS: t\n\tS: s\nP: B\n\tメモ\n\t\tS: s\n\tS: s').paragraphs, [
      { name: 'A', items: ['topic', 'reason1'] },
      { name: 'B', items: ['reason1', 'reason2'] },
    ])
  })

  it('字下げ 0 でなくてよい（上に題のメモを置いて、その子に P を並べる）', () => {
    const text = 'Using Smartphone\n\tP: Advantage\n\t\tTS: t\n\tP: Disadvantage\n\t\tTS: t'
    assert.deepEqual(groups(text).paragraphs, [
      { name: 'Advantage', items: ['topic'] },
      { name: 'Disadvantage', items: ['topic'] },
    ])
    assert.equal(readOutline(text, true).roles.has(0), false)
  })

  it('どの P の下にも無い項目は、パラグラフの外', () => {
    const { loose, paragraphs } = groups('TS: 全体\nS: 外\nP: A\n\tS: 中\nS: また外')
    assert.deepEqual(loose, ['topic', 'reason1', 'reason2'])
    assert.deepEqual(paragraphs, [{ name: 'A', items: ['reason1'] }])
  })

  it('P を付けていない字下げ 0 の項目は、パラグラフではない（メモ）', () => {
    // 今までの書き方（S1 の下に中身）は、印の付いた TS: の 1 行だけが役割で、ほかはメモ
    const reading = readOutline(ESSAY, true)
    assert.deepEqual(reading.paragraphs, [])
    assert.deepEqual(
      reading.items.map((i) => i.label),
      ['Using Smartphone has several advantages.'],
    )
    assert.equal(readOutline(ESSAY_ORIGINAL, true).items.length, 1)
  })

  it('行ごとに、印・中身・番号・属するパラグラフを引ける（detail はすぐ前のサポートの番号）', () => {
    const { roles } = readOutline(
      'メモ\nP: A\n\tTS: t\n\tD: early\n\tS: a\n\tD: x\nP: B\n\tS: b\n\t\tD: y',
    )
    const of = (line: number) => {
      const r = roles.get(line)
      return r === undefined ? null : [r.mark, r.number, r.paragraph, r.label]
    }
    assert.equal(of(0), null)
    assert.deepEqual(of(1), ['paragraph', 1, 0, 'A'])
    assert.deepEqual(of(2), ['topic', null, 0, 't'])
    assert.deepEqual(of(3), ['example', null, 0, 'early'])
    assert.deepEqual(of(4), ['reason', 1, 0, 'a'])
    assert.deepEqual(of(5), ['example', 1, 0, 'x'])
    assert.deepEqual(of(6), ['paragraph', 2, 1, 'B'])
    assert.deepEqual(of(7), ['reason', 1, 1, 'b'])
    assert.deepEqual(of(8), ['example', 1, 1, 'y'])
  })

  it('呼び方: 複数のパラグラフの文章か、P を付けた項目があれば授業の呼び方', () => {
    assert.equal(usesClassTerms(readOutline('TS: t\nS: a')), false)
    assert.equal(usesClassTerms(readOutline('P: A\n\tTS: t')), true)
    assert.equal(usesClassTerms(readOutline('TS: t', true)), true)
  })
})

describe('bareReasons（detail の無いサポート）', () => {
  it('すぐ後ろの項目が detail でないサポート', () => {
    const items = outlineRoles('TS: t\nS: a\nD: x\nS: b\nS: c\nCS: e')
    assert.deepEqual(
      bareReasons(items).map((i) => i.label),
      ['b', 'c'],
    )
  })
})

describe('setRole（役割を付ける = 名前の頭の印を付け替える）', () => {
  const text = '意見\n\t理由\n\t\t例\n\tS1: 前の印\n\tCS:'

  it('印を付ける・付け替える・外す（中身は変えない）', () => {
    assert.equal(setRole(text, 0, 'topic')?.text.split('\n')[0], 'TS: 意見')
    assert.equal(setRole(text, 1, 'reason')?.text.split('\n')[1], '\tS: 理由')
    assert.equal(setRole(text, 2, 'example')?.text.split('\n')[2], '\t\tD: 例')
    assert.equal(setRole(text, 1, 'conclusion')?.text.split('\n')[1], '\tCS: 理由')
    assert.equal(setRole(text, 1, 'paragraph')?.text.split('\n')[1], '\tP: 理由')
    assert.equal(setRole(text, 3, 'example')?.text.split('\n')[3], '\tD: 前の印')
    assert.equal(setRole(text, 3, null)?.text.split('\n')[3], '\t前の印')
    assert.equal(setRole(text, 1, 'reason')?.line, 1)
  })

  it('同じ役割の印・印の無い行から外す、は何もしない', () => {
    assert.equal(setRole(text, 3, 'reason'), null)
    assert.equal(setRole(text, 1, null), null)
  })

  it('中身の無い印だけの行は、付け替えられるが外せない', () => {
    assert.equal(setRole(text, 4, 'example')?.text.split('\n')[4], '\tD:')
    assert.equal(setRole(text, 4, null), null)
  })

  it('本文にある項目ならどれにも付けられる（中心にも）。仮の中心・無い行には付けられない', () => {
    assert.equal(canSetRole(text, 0), true)
    assert.equal(canSetRole(text, 2), true)
    assert.equal(canSetRole(text, -1), false)
    assert.equal(canSetRole(text, 99), false)
    assert.equal(setRole(text, -1, 'topic'), null)
    assert.equal(setRole(text, 99, 'topic'), null)
    // 複数のパラグラフの文章（いつも仮の中心）でも、字下げ 0 の行に付けられる
    assert.equal(setRole('Advantage\n\tx\nB', 0, 'paragraph', true)?.text, 'P: Advantage\n\tx\nB')
  })

  it('実物を手で直す: 役割を付けていくと、型どおりの読み方になる', () => {
    let outline = 'Advantage\n\tgood\n\tcontact\n\t\tright now'
    for (const [line, mark] of [
      [0, 'paragraph'],
      [1, 'topic'],
      [2, 'reason'],
      [3, 'example'],
    ] as const) {
      outline = setRole(outline, line, mark, true)?.text ?? outline
    }
    assert.equal(outline, 'P: Advantage\n\tTS: good\n\tS: contact\n\t\tD: right now')
  })
})

describe('renameContent（印を残して中身だけを書き換える）', () => {
  it('印の付いた行は中身だけが変わる。印の無い行は名前そのもの', () => {
    const text = '意見\n\tS1: 前\n\t理由'
    assert.equal(renameContent(text, 1, '後')?.text, '意見\n\tS: 後\n\t理由')
    assert.equal(renameContent(text, 2, '後')?.text, '意見\n\tS1: 前\n\t後')
    assert.equal(renameContent(text, 0, '後')?.text, '後\n\tS1: 前\n\t理由')
    assert.equal(renameContent(text, 1, '  '), null)
  })

  it('打った名前が印で始まっていれば、その印になる（付ける・付け替える）', () => {
    const text = '意見\n\tS: 前\n\t理由'
    assert.equal(renameContent(text, 2, 'D: 例')?.text, '意見\n\tS: 前\n\tD: 例')
    assert.equal(renameContent(text, 1, 'D: 例')?.text, '意見\n\tD: 例\n\t理由')
  })
})
