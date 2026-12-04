import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildDraftChatMessages, DRAFT_CHAT_SYSTEM, draftChatSystem } from '../src/ai/draft-chat.js'
import {
  buildOutlineReviewPrompt,
  isMultiParagraphs,
  OUTLINE_SYSTEM,
  outlineSystem,
} from '../src/ai/outline-review.js'
import { buildQuestionPrompt, QUESTION_SYSTEM, questionSystem } from '../src/ai/questions.js'
import { buildUserPrompt, SYSTEM_PROMPT, scoringSystem } from '../src/ai/scoring.js'
import {
  buildTranslationPrompt,
  isMultiDraft,
  TRANSLATION_SYSTEM,
  translationSystem,
} from '../src/ai/translation.js'
import { parseAssignment } from '../src/shared/assignment.js'
import { CRITERIA } from '../src/shared/feedback.js'
import { isOutlineReviewStale, type SavedOutlineReview } from '../src/shared/ideas.js'
import { parseTranslation } from '../src/shared/translation.js'
import { ESSAY } from './essay-fixture.js'

/**
 * 複数のパラグラフの文章（課題のパラグラフ数が 2 以上）のときの AI のプロンプト（`docs/plans/archive/multi-paragraph-essay.md`）。
 * 1 パラグラフの課題のプロンプトが変わらないことも確かめる。実 API は叩かない。
 */

const SINGLE = parseAssignment(
  '# Uniforms\n\n- 語数: 120-150\n- 文数: 8-10\n\n## 条件\n\n理由を 3 つ\n',
)
const MULTI = parseAssignment(
  '# スマートフォンの使用\n\n- 語数:\n- 文数:\n- パラグラフ数: 2\n\n## 条件\n\nパラグラフを２つ。\n',
)
const DRAFT = 'Smartphones have advantages. We can call friends.\n\nHowever, they waste time.'

describe('1 パラグラフの課題のシステムプロンプトは今までと同じ', () => {
  it('opinion paragraph（1 段落）として伝える', () => {
    assert.equal(SYSTEM_PROMPT, scoringSystem(false))
    assert.equal(DRAFT_CHAT_SYSTEM, draftChatSystem(false))
    assert.equal(OUTLINE_SYSTEM, outlineSystem(false))
    assert.equal(QUESTION_SYSTEM, questionSystem(false))
    assert.equal(TRANSLATION_SYSTEM, translationSystem(false))
    for (const system of [SYSTEM_PROMPT, DRAFT_CHAT_SYSTEM, OUTLINE_SYSTEM, QUESTION_SYSTEM]) {
      assert.match(system, /opinion paragraph/)
    }
    assert.match(SYSTEM_PROMPT, /英語の 1 段落/)
    assert.match(SYSTEM_PROMPT, /1 つの段落としてまとまっているか/)
    assert.match(TRANSLATION_SYSTEM, /英語の 1 段落/)
    // アウトラインは、生徒が付けた役割の印で読む（印の無い項目はメモ）
    assert.match(OUTLINE_SYSTEM, /「TS:」= 意見（topic sentence の元）、「S:」= 理由/)
    assert.match(OUTLINE_SYSTEM, /印の無い項目は生徒のメモ/)
    assert.doesNotMatch(OUTLINE_SYSTEM, /「P:」/)
    // 形式で言い換える文も、1 パラグラフでは元の文のまま（空白も）
    assert.ok(
      DRAFT_CHAT_SYSTEM.includes(
        '- opinion paragraph を書くことや英語と関係のない質問には、短く答えるか、ここでは扱わないと伝えます。',
      ),
    )
    assert.ok(
      QUESTION_SYSTEM.includes(
        '- opinion paragraph を書くことと関係のない質問には、短く答えるか、ここでは扱わないと伝えます。',
      ),
    )
    assert.ok(SYSTEM_PROMPT.includes('- 段落全体を書き直した文は、どこにも書かないでください。'))
    assert.ok(
      TRANSLATION_SYSTEM.includes('番号ごとに訳します。段落全体は文脈を知るためのものです。'),
    )
    assert.ok(TRANSLATION_SYSTEM.includes('kind="title" の付いた文は段落のタイトルです。'))
  })
})

describe('複数のパラグラフの文章のシステムプロンプト', () => {
  const all = [
    scoringSystem(true),
    draftChatSystem(true),
    outlineSystem(true),
    questionSystem(true),
    translationSystem(true),
  ]

  it('opinion paragraph・1 段落と言い切らず、複数のパラグラフの文章として伝える', () => {
    for (const system of all) {
      assert.doesNotMatch(system, /opinion paragraph/)
      assert.doesNotMatch(system, /1 段落/)
      assert.match(system, /複数のパラグラフ/)
    }
  })

  it('採点: 観点と配点はそのまま、構成の「見ること」はパラグラフごとの型と、パラグラフのつながり', () => {
    const system = scoringSystem(true)
    for (const c of CRITERIA) assert.ok(system.includes(`- ${c.label}（${c.key}）${c.max} 点: `))
    assert.match(system, /各パラグラフの最初に topic sentence/)
    assert.match(system, /パラグラフどうしが transition/)
    assert.match(system, /パラグラフ数の指定を満たしているか/)
    assert.match(system, /課題に無い型.*は求めません/)
    assert.doesNotMatch(system, /意見がはっきりしているか/)
    // 綴りの誤りのまとめ方などの決まりは変わらない
    assert.match(system, /spellings にまとめて全部挙げます/)
  })

  it('アウトラインの指摘: 名前の頭の印（P = パラグラフ・TS / S / D / CS）が役割で、印の無い項目はメモ', () => {
    const system = outlineSystem(true)
    assert.match(
      system,
      /「P:」= パラグラフ（名前。本文にはなりません。その下の項目がそのパラグラフに属します）/,
    )
    assert.match(system, /「TS:」= topic sentence/)
    assert.match(system, /「D:」= detail・例（サポートの子か、すぐ後ろに並べる）/)
    assert.match(system, /印の無い項目は生徒のメモ（考えかけ）で、構成には入りません/)
    assert.match(system, /印の無い項目（メモ）は指摘の対象にしません/)
    assert.match(system, /CS は最後のパラグラフにあれば足ります/)
    assert.doesNotMatch(system, /「TS:」= 意見/)
    // 直した項目は出させない決まりは変わらない
    assert.match(system, /直した項目・書き換えた案・足すべき項目の文そのものは書きません/)
  })
})

describe('アウトラインの印の読み方は、システムプロンプトで伝える', () => {
  it('ユーザーのメッセージには、印の説明の節を足さない（アウトラインは書いたまま渡す）', () => {
    const prompt = buildOutlineReviewPrompt({
      theme: 'T',
      conditions: '',
      outline: 'TS: 意見\n\tS: a\n\t\tD: x\nメモ',
    })
    assert.doesNotMatch(prompt, /アウトラインの印/)
    assert.ok(prompt.endsWith('<outline>\nTS: 意見\n\tS: a\n\t\tD: x\nメモ\n</outline>'))
  })
})

describe('渡す課題と本文', () => {
  it('採点: パラグラフ数の指定と、アプリが数えたパラグラフ数を渡す', () => {
    const prompt = buildUserPrompt({ assignment: MULTI, draft: DRAFT, title: '' })
    assert.match(prompt, /- パラグラフ数の指定: 2 パラグラフ/)
    assert.match(prompt, /- 文数: 3\n- パラグラフ数: 2\n/)
    assert.ok(prompt.includes(`<text>\n${DRAFT}\n</text>`))
  })

  it('採点: 指定の無い課題には、パラグラフ数を出さない（今までと同じ）', () => {
    const prompt = buildUserPrompt({ assignment: SINGLE, draft: 'I agree.', title: '' })
    assert.doesNotMatch(prompt, /パラグラフ数/)
    assert.ok(prompt.includes('<paragraph>\nI agree.\n</paragraph>'))
  })

  it('AI に質問: 最初のメッセージにパラグラフ数の指定と数えた値を付ける', () => {
    const [first] = buildDraftChatMessages({
      assignment: MULTI,
      draft: DRAFT,
      title: '',
      history: [],
      question: 'つなぎ方は？',
    })
    assert.match(first?.content ?? '', /- パラグラフ数の指定: 2 パラグラフ/)
    assert.match(first?.content ?? '', /- パラグラフ数: 2\n/)
    assert.ok(first?.content.includes(`<text>\n${DRAFT}\n</text>`))
    const [single] = buildDraftChatMessages({
      assignment: SINGLE,
      draft: 'I agree.',
      title: '',
      history: [],
      question: 'q',
    })
    assert.doesNotMatch(single?.content ?? '', /パラグラフ数/)
  })

  it('アウトラインの指摘: パラグラフ数の指定があるときだけ渡す', () => {
    const input = { theme: 'T', conditions: 'C', outline: ESSAY }
    assert.match(
      buildOutlineReviewPrompt({ ...input, paragraphs: '2' }),
      /## 課題のパラグラフ数の指定\n2 パラグラフ\n/,
    )
    assert.doesNotMatch(buildOutlineReviewPrompt(input), /パラグラフ数/)
    assert.doesNotMatch(buildOutlineReviewPrompt({ ...input, paragraphs: '' }), /パラグラフ数/)
    assert.equal(isMultiParagraphs('2'), true)
    assert.equal(isMultiParagraphs('1-3'), true)
    assert.equal(isMultiParagraphs('1'), false)
    assert.equal(isMultiParagraphs(''), false)
    assert.equal(isMultiParagraphs(undefined), false)
    assert.equal(isMultiParagraphs('たくさん'), false)
  })

  it('AI案への質問: アウトラインの読み方は、指摘を出したときのパラグラフ数に合わせる', () => {
    const saved: SavedOutlineReview = {
      theme: 'T',
      conditions: '',
      outline: ESSAY,
      review: { summary: 'よい', findings: [] },
      createdAt: '2026-12-04T00:00:00.000Z',
    }
    const ask = (s: SavedOutlineReview) =>
      buildQuestionPrompt({ context: { kind: 'outline', saved: s }, history: [], question: 'q' })
    assert.match(ask({ ...saved, paragraphs: '2' }), /「P:」= パラグラフ/)
    assert.match(ask(saved), /「TS:」= 意見/)
    assert.doesNotMatch(ask(saved), /「P:」/)
  })

  it('日本語訳: 下書きが複数のパラグラフなら「文章全体」として渡す', () => {
    assert.equal(isMultiDraft(DRAFT), true)
    assert.equal(isMultiDraft('One.\nStill one.'), false)
    const multi = buildTranslationPrompt({ title: '', draft: DRAFT, sentences: ['a', 'b'] })
    assert.ok(multi.startsWith(`## 文章全体\n<text>\n${DRAFT}\n</text>`))
    const single = buildTranslationPrompt({ title: '', draft: 'One.', sentences: ['One.'] })
    assert.ok(single.startsWith('## 段落全体\n<paragraph>\nOne.\n</paragraph>'))
  })
})

describe('保存した結果', () => {
  it('アウトラインの指摘は、パラグラフ数の指定が変わっても「変わっています」', () => {
    const saved: SavedOutlineReview = {
      theme: 'T',
      conditions: 'C',
      outline: 'A',
      review: { summary: '', findings: [] },
      createdAt: '',
    }
    assert.equal(isOutlineReviewStale(saved, 'T', 'C', 'A'), false)
    assert.equal(isOutlineReviewStale(saved, 'T', 'C', 'A', ''), false)
    assert.equal(isOutlineReviewStale(saved, 'T', 'C', 'A', '2'), true)
    assert.equal(isOutlineReviewStale({ ...saved, paragraphs: '2' }, 'T', 'C', 'A', '2'), false)
    assert.equal(isOutlineReviewStale({ ...saved, paragraphs: '2' }, 'T', 'C', 'A'), true)
  })

  it('訳の文のパラグラフの番号を読む（古い結果には無い）', () => {
    const json = JSON.stringify({
      version: 1,
      translatedAt: '',
      draft: DRAFT,
      sentences: [
        { en: 'a', ja: 'あ', paragraph: 1 },
        { en: 'b', ja: 'い', paragraph: 2 },
        { en: 'c', ja: 'う' },
      ],
    })
    assert.deepEqual(parseTranslation(json)?.sentences, [
      { en: 'a', ja: 'あ', paragraph: 1 },
      { en: 'b', ja: 'い', paragraph: 2 },
      { en: 'c', ja: 'う' },
    ])
  })
})
