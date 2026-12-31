import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { AiOutputError } from '../src/ai/errors.js'
import {
  buildHouseReplyPrompt,
  buildHouseRetellPrompt,
  buildHouseTopicsPrompt,
  type HouseReplySlot,
  parseHouseReplyOutput,
  parseHouseRetellOutput,
  parseHouseTopicsOutput,
  placeQuestions,
  planHouseTopics,
} from '../src/ai/house.js'
import { type HouseCard, type HouseRecord, readHouse } from '../src/shared/house.js'

const at = ''
const write = (card: HouseCard, target: number | null, text: string): HouseRecord => ({
  at,
  type: 'write',
  card,
  target,
  replaces: null,
  text,
  question: '',
  questions: [],
  reply: {
    text,
    say: '',
    understood: [],
    comment: '',
    tips: [],
    words: [],
    item: 'pot',
    guess: '',
  },
})
const STATE = readHouse([
  { at, type: 'size', size: 'two' },
  write('opinion', null, 'Cooking is better.'),
  write('why', 1, 'It is cheap.'),
  write('example', 2, 'Curry costs 10 dollars.'),
])
const TOPIC = { question: 'Is cooking better?', ja: '自炊は良いか', resident: 'emma' } as const
const SLOTS: HouseReplySlot[] = [
  { card: 'so', target: 'self' },
  { card: 'why', target: 1 },
]
const output = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    text: 'I can save money.',
    say: 'That is nice!',
    understood: ['a', 'b', 'c', 'd', 'e'],
    questions: [
      { n: 1, en: 'What will you buy?', ja: '何を買う？' },
      { n: 1, en: 'Twice?', ja: '' },
      { n: 2, en: '他の理由は？', ja: '' },
      { n: 9, en: 'Where?', ja: '' },
    ],
    comment: '良い',
    tips: ['1', '2', '3'],
    words: [{ en: 'save', ja: '節約する' }],
    item: 'piggy',
    guess: 'Why is it healthy?',
    ...over,
  })
const parse = (over: Record<string, unknown> = {}, text = 'I can save money', guess = '') =>
  parseHouseReplyOutput(output(over), { text, slots: SLOTS, guess })

describe('街の返事', () => {
  it('生徒には見えない文の番号は、説明に出さない', () => {
    const { reply } = parse({
      comment: '1 つの点にしぼって、[2] をきちんと支えています。',
      tips: ['理由[2]を支える点を書く。', '番号は無い'],
    })
    assert.equal(reply.comment, '1 つの点にしぼって、前の文をきちんと支えています。')
    assert.deepEqual(reply.tips, ['理由を支える点を書く。', '番号は無い'])
  })

  it('上限で切り、使えない質問（番号の重なり・日本語・知らない番号）は落とす', () => {
    const { reply, questions } = parse()
    assert.equal(reply.understood.length, 4)
    assert.equal(reply.tips.length, 2)
    // 文が建ったときは、使う語も・頼んでいない予想の直しも要らない
    assert.deepEqual(reply.words, [])
    assert.equal(reply.guess, '')
    assert.deepEqual(placeQuestions(questions, 7), [
      { card: 'so', target: 7, en: 'What will you buy?', ja: '何を買う？' },
    ])
    assert.equal(parse({}, 'x', 'Why it healthy?').reply.guess, 'Why is it healthy?')
  })

  it('全部日本語なら、AI が英文を返しても建てずに、使う語を返す', () => {
    const { reply, questions } = parse({}, 'お金が節約できる')
    assert.equal(reply.text, '')
    assert.deepEqual(reply.words, [{ en: 'save', ja: '節約する' }])
    assert.deepEqual(questions, [])
    assert.deepEqual(reply.understood, [])
  })

  it('知らない絵は frame。日本語の残った英文・ひとことの無い返事は受け取らない', () => {
    assert.equal(parse({ item: 'rocket' }).reply.item, 'frame')
    assert.throws(() => parse({ text: 'I can 節約 money.' }), AiOutputError)
    assert.throws(() => parse({ say: '' }), AiOutputError)
    assert.throws(() => parse({ text: '', comment: '' }), AiOutputError)
  })

  it('プロンプトに、家の文・質問・次の質問の場所が入る。住人の事情も入る', () => {
    const prompt = buildHouseReplyPrompt({
      topic: TOPIC,
      state: STATE,
      card: 'so',
      target: 3,
      replaces: null,
      question: 'So what?',
      text: 'I can travel.',
      guess: 'Why it cheap?',
      slots: SLOTS,
    })
    for (const part of [
      'Emma',
      'Is cooking better?',
      '    - [3] 例: Curry costs 10 dollars.',
      '続きになる文: [3]',
      '続きになる文: 今書いた文',
      '<text>\nI can travel.\n</text>',
      'Why it cheap?',
    ]) {
      assert.ok(prompt.includes(part), part)
    }
  })
})

describe('街のお題', () => {
  const spec = planHouseTopics(3, ['Is A better than B?'], () => 0)

  it('分野は重ねず、最近のお題を渡す', () => {
    assert.equal(new Set(spec.items.map((i) => i.field)).size, 3)
    assert.match(buildHouseTopicsPrompt(spec), /Is A better than B\?/)
  })

  it('使えないもの・最近と同じものは落とす', () => {
    const topic = (question: string, resident = 'leo') => ({ question, ja: '訳', resident })
    const text = JSON.stringify({
      topics: [topic('is a better than b?'), topic('Q?', 'bob'), topic('日本語？'), topic('Q1?')],
    })
    assert.deepEqual(parseHouseTopicsOutput(text, spec), [topic('Q1?')])
    assert.throws(() => parseHouseTopicsOutput('{"topics":[]}', spec), AiOutputError)
    assert.throws(() => parseHouseTopicsOutput('x', spec), AiOutputError)
  })
})

describe('言い返し', () => {
  const retell = (over: Record<string, unknown> = {}) =>
    parseHouseRetellOutput(
      JSON.stringify({
        say: 'You think so. Is that right?',
        rooms: [
          { n: 1, ja: '安いこと' },
          { n: 5, ja: '無い部屋' },
        ],
        sentences: ['First, it is cheap.', 'For example, curry costs 10 dollars.'],
        notes: ['1', '2', '3', '4'],
        ...over,
      }),
      STATE,
    )

  it('部屋の番号を id にし、無い部屋は落とす', () => {
    const result = retell()
    assert.deepEqual(result.rooms, [{ id: 2, ja: '安いこと' }])
    assert.equal(result.sentences.length, 2)
    assert.equal(result.notes.length, 3)
  })

  it('文の数が合わない・日本語が残っていれば、つなぎは整えない', () => {
    assert.deepEqual(retell({ sentences: ['One.'] }).sentences, [])
    assert.deepEqual(retell({ sentences: ['One.', '二つ目'] }).sentences, [])
    assert.throws(() => retell({ say: '' }), AiOutputError)
  })

  it('看板の文はエッセイに入れない', () => {
    const prompt = buildHouseRetellPrompt({ topic: TOPIC, state: STATE })
    assert.ok(prompt.includes('1. （理由）It is cheap.'))
    assert.ok(!prompt.includes('Cooking is better.'))
  })
})
