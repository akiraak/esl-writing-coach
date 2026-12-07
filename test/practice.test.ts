import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { AiOutputError } from '../src/ai/errors.js'
import {
  buildPracticePrompt,
  buildPracticeReviewPrompt,
  parsePracticeOutput,
  parsePracticeReviewOutput,
  practiceReviewSystem,
  practiceSchema,
} from '../src/ai/practice.js'
import {
  needsStock,
  nextPractice,
  PRACTICE_FIELDS,
  PRACTICE_KINDS,
  type PracticeKind,
  parsePracticeText,
  planPractice,
  practicePhrases,
  shapeOf,
  targetsOf,
} from '../src/shared/practice.js'

const BODY = { ts: 'Topic.', s1: 'S one.', d1: 'D one.', s2: 'S two.', d2: 'D two.' }

function outputOf(kind: PracticeKind): Record<string, unknown> {
  return {
    theme: 'Pets',
    first: kind === 'conclusion' ? { ...BODY, cs: 'End.' } : { ...BODY },
    ...(kind === 'link' ? { second: { ...BODY, ts: 'Linking topic.' } } : {}),
    hint: '言うこと',
  }
}

describe('お題の形', () => {
  it('抜く所の役割は種類どおり。CS は CS の練習にだけある', () => {
    const roles = { topic: 'topic', link: 'topic', support: 'reason', detail: 'example' }
    for (const kind of PRACTICE_KINDS) {
      const shape = shapeOf(kind)
      for (const t of targetsOf(kind)) {
        assert.equal(
          shape[t.paragraph]?.[t.sentence],
          kind === 'conclusion' ? 'conclusion' : roles[kind],
        )
      }
      assert.equal(shape.flat().includes('conclusion'), kind === 'conclusion')
    }
    assert.equal(targetsOf('link')[0]?.paragraph, 1)
  })

  it('最近の分野を避け、S・D は 1 番も 2 番も選ばれる。テーマは 20 個まで渡す', () => {
    const recent = Array.from({ length: 30 }, (_, i) => ({
      theme: `T${i}`,
      field: PRACTICE_FIELDS[i % PRACTICE_FIELDS.length] as string,
    }))
    const low = planPractice('support', recent, () => 0)
    const high = planPractice('support', recent, () => 0.999)
    assert.equal(low.field, PRACTICE_FIELDS[7])
    assert.equal(low.target.sentence, 1)
    assert.equal(high.target.sentence, 3)
    assert.equal(low.recentThemes.length, 20)
    assert.equal(low.recentThemes[0], 'T0')
  })
})

describe('お題の生成', () => {
  it('プロンプトに分野・抜く所・最近のテーマが入る', () => {
    const recent = [{ theme: 'School lunches', field: '学校生活' }]
    const link = buildPracticePrompt(planPractice('link', recent, () => 0))
    assert.match(link, /空欄にする所: second の ts/)
    assert.match(link, /対比/)
    assert.match(link, /- School lunches/)
    const detail = buildPracticePrompt(planPractice('detail', [], () => 0.999))
    assert.match(detail, /空欄にする所: first の d2/)
    assert.match(detail, new RegExp(`分野: ${PRACTICE_FIELDS.at(-1)}`))
    assert.doesNotMatch(detail, /最近使ったテーマ/)
  })

  it('スキーマは種類の形に合わせる', () => {
    assert.deepEqual(practiceSchema('topic')['required'], ['theme', 'first', 'hint'])
    assert.deepEqual(practiceSchema('link')['required'], ['theme', 'first', 'second', 'hint'])
    assert.match(JSON.stringify(practiceSchema('conclusion')), /"cs"/)
    assert.doesNotMatch(JSON.stringify(practiceSchema('topic')), /"cs"/)
  })

  it('出力をお題にし、保存した JSON から同じものを読める', () => {
    for (const kind of PRACTICE_KINDS) {
      const spec = planPractice(kind, [], () => 0)
      const text = parsePracticeOutput(JSON.stringify(outputOf(kind)), spec)
      assert.deepEqual(
        text.paragraphs.map((p) => p.map((s) => s.role)),
        shapeOf(kind),
      )
      assert.deepEqual(parsePracticeText(kind, JSON.stringify(text)), text)
    }
  })

  it('足りない文・日本語の混じった英文は受け取らない', () => {
    const spec = planPractice('topic', [], () => 0)
    const good = outputOf('topic')
    for (const bad of [
      'not json',
      JSON.stringify({ ...good, first: { ...BODY, d2: ' ' } }),
      JSON.stringify({ ...good, first: { ...BODY, s1: 'ペット are cute.' } }),
      JSON.stringify({ ...good, first: undefined }),
      JSON.stringify({ ...good, hint: '' }),
    ]) {
      assert.throws(() => parsePracticeOutput(bad, spec), AiOutputError)
    }
  })

  it('壊れた保存は null', () => {
    assert.equal(parsePracticeText('topic', '{'), null)
    assert.equal(parsePracticeText('topic', '{"paragraphs":[],"target":{}}'), null)
  })
})

describe('次のお題', () => {
  const q = (id: number, kind: PracticeKind, answer: string | null) => ({ id, kind, answer })

  it('その種類の未回答のうち、いちばん前に作ったもの', () => {
    const list = [q(5, 'topic', null), q(4, 'link', null), q(3, 'topic', null), q(1, 'topic', 'x')]
    assert.equal(nextPractice(list, 'topic')?.id, 3)
    assert.equal(nextPractice(list, 'topic', 3)?.id, 5)
    assert.equal(nextPractice(list, 'detail'), null)
  })

  it('作り置きは、未回答のお題を開いていて、ほかに未回答が無いときだけ', () => {
    const open = q(3, 'topic', null)
    assert.equal(needsStock([open, q(2, 'link', null)], open), true)
    assert.equal(needsStock([open, q(4, 'topic', null)], open), false)
    const answered = q(1, 'topic', 'x')
    assert.equal(needsStock([answered], answered), false)
  })

  it('どの種類にも使える表現がある', () => {
    for (const kind of PRACTICE_KINDS) assert.equal(practicePhrases(kind).length, 1, kind)
    assert.equal(practicePhrases('link')[0]?.title.en, 'Linking paragraphs')
    assert.equal(practicePhrases('detail')[0]?.role, 'example')
  })
})

describe('書いた文を見る', () => {
  it('抜いた所は空欄にして、お手本は一例として渡す', () => {
    const spec = planPractice('link', [], () => 0)
    const text = parsePracticeOutput(JSON.stringify(outputOf('link')), spec)
    const prompt = buildPracticeReviewPrompt({
      question: { kind: 'link', ...text },
      answer: 'My sentence.',
    })
    assert.match(prompt, /パラグラフ 2\nTS: ＿＿＿\nS1: S one\./)
    assert.match(prompt, /お手本（一例）\nLinking topic\./)
    assert.match(prompt, /<answer>\nMy sentence\.\n<\/answer>/)
    for (const kind of PRACTICE_KINDS) assert.match(practiceReviewSystem(kind), /お手本は一例/)
  })

  it('書いた文に無い引用は消し、指摘は 3 つまで', () => {
    const finding = (quote: string) => ({ quote, hint: 'h', fix: 'f' })
    const out = parsePracticeReviewOutput(
      JSON.stringify({
        ok: false,
        comment: 'もう少し',
        findings: ['I has', 'I have', '', 'dog'].map(finding),
      }),
      'I has a dog.',
    )
    assert.deepEqual(
      out.findings.map((f) => f.quote),
      ['I has', '', ''],
    )
    assert.throws(() => parsePracticeReviewOutput('{"comment":"x"}', 'a'), AiOutputError)
  })
})
