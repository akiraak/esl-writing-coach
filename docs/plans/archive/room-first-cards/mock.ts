/**
 * 「先に部屋を選ぶ」の動く見本（`../room-first-cards.md`）。アプリの決まり・絵・スタイルをそのまま使い、下の欄だけを新しくする。
 * AI は呼ばない（書いた文をそのまま建てる）。作り方は `build.sh`。
 */
import { h, replace } from '../../../../src/browser/dom.js'
import { getLang, onLangRequest, setLang, t } from '../../../../src/browser/i18n.js'
import { header } from '../../../../src/browser/ui.js'
import { building } from '../../../../src/browser/views/building.js'
import {
  cardLabel,
  face,
  freshTag,
  placeName,
  planRows,
  roleClass,
  termTag,
  todoText,
} from '../../../../src/browser/views/house-parts.js'
import {
  contentsOf,
  type HouseCard,
  type HouseItem,
  type HouseQuestion,
  type HouseRecord,
  type HouseState,
  handCard,
  nextNeeded,
  paragraphCount,
  partSlot,
  placesFor,
  questionFor,
  readHouse,
  reasonsOf,
  roleOf,
  SIZE_RULE,
  termOf,
} from '../../../../src/shared/house.js'

// --- 見本の文 ---------------------------------------------------------------

const at = '2026-12-31T00:00:00.000Z'
const UNDERSTOOD = ['予定に空きを残す方が良い', '途中で見つけた店に寄れる']
const write = (
  card: HouseCard,
  target: number | null,
  text: string,
  item: HouseItem = 'frame',
  questions: HouseQuestion[] = [],
): HouseRecord => ({
  at,
  type: 'write',
  card,
  target,
  replaces: null,
  text,
  question: '',
  reply: { text, say: '', understood: UNDERSTOOD, comment: '', tips: [], words: [], item, guess: '' },
  questions,
})
const guess = (target: number, text = ''): HouseRecord => ({ at, type: 'guess', target, text })
const size = (value: 'one' | 'two' | 'three'): HouseRecord => ({ at, type: 'size', size: value })
const ask = (card: HouseCard, target: number, en: string, ja: string): HouseQuestion => ({ card, target, en, ja })

const OPINION = 'I think that leaving free time in the plan makes a trip better.'
const SHOPS = 'You can visit shops and places that you find on the way.'
const LOCAL = 'You can find a local place that is not in the guidebook.'
const NOODLES = 'For example, in Japan you can eat noodles at a small shop in a train station.'
const REST = 'Free time also helps you rest during the trip.'
const PEOPLE = 'You can also talk with local people.'
const SISTER = 'My sister made a friend at a small cafe in Kyoto.'

const roomQuestions = [
  ask('support', 2, 'What else can you do when you find a new place?', '新しい場所を見つけたら、ほかに何ができる？'),
  ask('support', 6, 'How does free time help your body?', '空いた時間は、体にどう良いの？'),
  ask('but', 1, 'What would a person who loves plans say?', '予定が好きな人は何と言うと思う？'),
]

const SCENES: { ja: string; en: string; records: HouseRecord[] }[] = [
  {
    ja: 'Room 1 の途中（家 4 と同じ形）',
    en: 'Room 1 half done (like house 4)',
    records: [
      size('two'),
      write('opinion', null, OPINION),
      write('why', 1, SHOPS),
      guess(2, 'Will you be busy?'),
      write('support', 2, LOCAL, 'globe'),
      write('example', 4, NOODLES, 'cup'),
      write('why', 1, REST, 'frame', roomQuestions),
      guess(6),
    ],
  },
  {
    ja: 'Room 1 ができたばかり',
    en: 'Room 1 just built',
    records: [size('two'), write('opinion', null, OPINION), write('why', 1, SHOPS), guess(2)],
  },
  {
    ja: '3 部屋の家',
    en: 'Three rooms',
    records: [
      size('three'),
      write('opinion', null, OPINION),
      write('why', 1, SHOPS),
      guess(2),
      write('support', 2, LOCAL, 'globe'),
      write('example', 4, NOODLES, 'cup'),
      write('support', 2, PEOPLE, 'person'),
      write('who', 6, SISTER, 'gift'),
      write('why', 1, REST),
      guess(8),
      write('support', 8, 'You do not have to hurry.', 'clock', [
        ask('example', 10, 'Can you tell me about a slow day on a trip?', '旅行でゆっくり過ごした日のことを教えて。'),
        ask('who', 10, 'Who needs a slow day?', 'ゆっくりした日が要るのはだれ？'),
        ask('number', 10, 'How many hours do you need?', '何時間くらい要る？'),
      ]),
    ],
  },
  {
    ja: 'ワンルーム',
    en: 'One room',
    records: [
      size('one'),
      write('opinion', null, OPINION),
      write('room', 1, 'Free time has three good points.'),
      write('why', 2, SHOPS),
      guess(3),
      write('example', 3, NOODLES, 'cup'),
      write('why', 2, REST),
      guess(6),
    ],
  },
]

const WORDS = {
  ja: {
    note: 'デザインの見本（AI は動きません。書いた文がそのまま建ちます）',
    ready: '全部の部屋がそろいました',
    readyNote: '仕上げに進むか、反対の声を足せます。',
    end: '見本はここまでです。上の場面のボタンで、もう一度試せます。',
    done: 'できた',
    optional: 'なくてもよい',
  },
  en: {
    note: 'Design mock-up (no AI: your sentence is built as you wrote it)',
    ready: 'Every room is ready',
    readyNote: 'Finish the house, or add the other side first.',
    end: 'The mock-up stops here. Pick a scene above to try again.',
    done: 'Done',
    optional: 'Optional',
  },
} as const

// --- 決まり（Phase 2 で `src/shared/house.ts` へ） ---------------------------

/** 部屋の番号（0 から。まだ無い部屋も数える）か、反対の声。 */
type Place = number | 'other'
const CARDS: readonly HouseCard[] = ['why', 'example', 'who', 'number', 'so', 'support', 'own', 'but', 'answer']
const DETAILS: readonly HouseCard[] = ['example', 'who', 'number', 'so']

interface Hand {
  cards: HouseQuestion[]
  more: boolean
}

/** 選んだ部屋のカード（detail → サポート → 自分の質問）。`turn` は「ほかの質問」を押した回数。 */
function handOf(state: HouseState, place: Place, turn: number): Hand {
  const all = CARDS.flatMap((card) =>
    placesFor(state, card).map((target) => questionFor(state, { card, target })),
  ).filter((q) => (handCard(state, q).reason ?? 'other') === place)
  const kinds = (cards: readonly HouseCard[]) =>
    cards.flatMap((card) => all.find((q) => q.card === card) ?? [])
  const details = kinds(DETAILS)
  const rest = kinds(['why', 'support', 'but', 'answer'])
  const room = 3 - rest.length
  const from = details.length > room ? (turn * room) % details.length : 0
  const shown = [...details.slice(from), ...details.slice(0, from)].slice(0, room)
  return { cards: [...shown, ...rest, ...kinds(['own'])], more: details.length > room }
}

const placeCount = (state: HouseState) => SIZE_RULE[state.size ?? 'two'].reasons

/** 次に要る部屋。全部そろっていれば null。 */
function neededPlace(state: HouseState): Place | null {
  const slot = nextNeeded(state)
  if (slot === null) return null
  return handCard(state, questionFor(state, slot)).reason ?? 'other'
}

// --- 画面 --------------------------------------------------------------------

interface Saved {
  scene?: number
  records?: HouseRecord[]
  place?: Place | null
  text?: string
}

const app = document.querySelector('#app') as HTMLElement
let scene = 0
let records: HouseRecord[] = SCENES[0]?.records ?? []
let place: Place | null = null
let turn = 0
let picked: string | null = null
let text = ''
let fresh: number | null = null
let ended = false

const key = (q: { card: HouseCard; target: number | null }) => `${q.card}:${q.target}`

function open(index: number): void {
  scene = index
  records = SCENES[index]?.records ?? []
  place = neededPlace(readHouse(records))
  turn = 0
  picked = null
  text = ''
  fresh = null
  ended = false
  draw()
}

function choose(next: Place): void {
  if (next === place) return
  place = next
  turn = 0
  picked = null
  fresh = null
  draw(true)
}

function build(q: HouseQuestion): void {
  const value = text.trim()
  if (value === '') return
  fresh = records.length
  records = [...records, write(q.card, q.target, value, nextItem())]
  // 本物では、新しい部屋ができると次の質問を予想する。見本では飛ばす
  if (q.card === 'why') records = [...records, guess(fresh)]
  text = ''
  picked = null
  turn = 0
  // 自分で選んだ部屋にまだ足りないものがあれば、その部屋に残る。そろったら次に要る部屋へ
  const state = readHouse(records)
  if (typeof place !== 'number' || missing(state, place).length === 0) place = neededPlace(state)
  draw(true)
}

const ITEMS: HouseItem[] = ['suitcase', 'plant', 'clock', 'books', 'guitar', 'sofa', 'gift', 'phone']
const nextItem = (): HouseItem => ITEMS[records.length % ITEMS.length] ?? 'frame'

function tools(): HTMLElement {
  const w = WORDS[getLang()]
  return h(
    'div',
    { class: 'mock-tools' },
    h('span', {}, w.note),
    h(
      'div',
      {},
      ...SCENES.map((s, i) =>
        h('button', { type: 'button', 'aria-pressed': String(i === scene), onclick: () => open(i) }, s[getLang()]),
      ),
    ),
  )
}

function bar(state: HouseState): HTMLElement {
  const m = t().town
  // 足りないものは、選んでいる部屋の分を先に出す
  const here = typeof place === 'number' ? missing(state, place)[0] : undefined
  const todo =
    here === undefined || typeof place !== 'number' ? todoText(state) : m.todo(m.todoFill(placeName(state, place), here))
  return h(
    'div',
    { class: 'tw-bar' },
    h('b', { lang: 'en' }, 'Is it a good idea to plan every part of a trip?'),
    h('span', { lang: 'ja' }, '旅行の予定を全部細かく決めておくのは良い考えか'),
    todo === null ? null : h('small', {}, todo),
    h('em', {}, m.result(paragraphCount(state))),
  )
}

function plan(state: HouseState): HTMLElement {
  return h(
    'aside',
    { class: 'tw-plan' },
    h('h2', {}, t().town.blueprint),
    h(
      'ul',
      {},
      ...planRows(state).map(({ part, label, term, depth }) =>
        h(
          'li',
          { class: `${roleClass(roleOf(state, partSlot(part)))} tw-d${Math.min(depth, 3)}${part.id === fresh ? ' now' : ''}` },
          h(
            'button',
            { type: 'button', disabled: true },
            h('small', {}, label, term === '' ? null : h('b', {}, term)),
            h('span', { lang: 'en' }, part.text),
          ),
        ),
      ),
    ),
  )
}

function picture(state: HouseState, chosen: HouseQuestion | undefined): HTMLElement {
  const site = building(state, {
    target: chosen === undefined || chosen.card === 'but' ? null : chosen.target,
    fresh,
    finishing: false,
  })
  if (typeof place === 'number') site.querySelectorAll('.tw-zone')[place]?.classList.add('picked')
  return site
}

const termsOf = (state: HouseState, index: number) =>
  state.size === 'one' ? [`S${index + 1}`, `D${index + 1}`] : ['TS', 'S1', 'D1', 'S2', 'D2']

/** その部屋にまだ無いもの。 */
function missing(state: HouseState, index: number): string[] {
  const reason = reasonsOf(state)[index]
  const parts = reason === undefined ? [] : [reason, ...contentsOf(state, reason.id)]
  const done = new Set(parts.map((p) => termOf(state, partSlot(p), p.id)))
  return termsOf(state, index).filter((term) => !done.has(term))
}

/** 部屋の進み（TS S1 D1 S2 D2）。書いたものは塗り、まだのものは点線。今書くものを囲む。 */
function progress(state: HouseState, index: number, now: string): HTMLElement {
  const left = new Set(missing(state, index))
  const role = (term: string) => (term === 'TS' ? 'tw-ts' : term.startsWith('S') ? 'tw-rs' : 'tw-ex')
  return h(
    'span',
    { class: 'tw-steps-row' },
    ...termsOf(state, index).map((term) =>
      h('i', { class: `${role(term)}${left.has(term) ? '' : ' done'}${term === now ? ' now' : ''}` }, term),
    ),
  )
}

function tab(state: HouseState, value: Place, name: string, body: Node, extra: string): HTMLElement {
  const full = handOf(state, value, 0).cards.length === 0
  return h(
    'button',
    {
      type: 'button',
      role: 'tab',
      class: `tw-tab ${extra}`,
      'aria-selected': String(value === place),
      disabled: full,
      onclick: () => choose(value),
    },
    h('b', {}, name, full ? h('span', { class: 'tw-ok', 'aria-label': WORDS[getLang()].done }, '✓') : null),
    body,
  )
}

function tabs(state: HouseState, chosen: HouseQuestion | undefined): HTMLElement {
  const m = t().town
  const reasons = reasonsOf(state)
  // 次の部屋までを出す（その先の部屋は、順番が来てから）
  const shown = Math.min(placeCount(state), reasons.length + 1)
  const other = state.parts.find((p) => p.card === 'but')
  const now = chosen === undefined ? '' : termOf(state, chosen)
  return h(
    'div',
    { class: 'tw-tabs', role: 'tablist' },
    ...Array.from({ length: shown }, (_, i) => {
      const reason = reasons[i]
      const name = placeName(state, i)
      return tab(state, i, reason === undefined ? `＋ ${name}` : name, progress(state, i, i === place ? now : ''), reason === undefined ? 'fresh' : '')
    }),
    tab(
      state,
      'other',
      other === undefined ? `＋ ${m.otherSide}` : m.otherSide,
      h('span', { class: 'tw-tab-note' }, WORDS[getLang()].optional),
      other === undefined ? 'fresh other' : 'other',
    ),
  )
}

function cardButton(state: HouseState, q: HouseQuestion, chosen: boolean): HTMLElement {
  const m = t().town
  const label = cardLabel(state, handCard(state, q))
  return h(
    'button',
    {
      type: 'button',
      class: `tw-card ${roleClass(roleOf(state, q))}${q.card === 'own' ? ' mine' : ''}${chosen ? ' up' : ''}`,
      'aria-pressed': String(chosen),
      onclick: () => {
        picked = key(q)
        draw(true)
      },
    },
    h('small', {}, h('span', { class: 'tw-kind' }, m.cards[q.card as keyof typeof m.cards]), termTag(label.term)),
    label.under === '' ? null : h('small', {}, label.under),
    h('b', { lang: 'en' }, q.en),
    h('span', { lang: 'ja' }, q.ja),
  )
}

function writer(state: HouseState, q: HouseQuestion): HTMLElement {
  const m = t().town
  const card = handCard(state, q)
  const { term, fresh: isNew } = cardLabel(state, card)
  const input = h('textarea', { id: 'answer', class: 'tw-input', lang: 'en', rows: 2, maxlength: 500, spellcheck: 'false', 'aria-label': m.input })
  input.value = text
  const go = h('button', { class: 'tw-go', type: 'button', onclick: () => build(q) }, m.submit)
  go.disabled = text.trim() === ''
  input.addEventListener('input', () => {
    text = input.value
    go.disabled = text.trim() === ''
  })
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.isComposing) {
      event.preventDefault()
      build(q)
    }
  })
  return h(
    'div',
    { class: `tw-answer ${roleClass(roleOf(state, q))}` },
    h(
      'div',
      { class: 'tw-chosen' },
      h('span', { class: 'tw-kind' }, m.cards[q.card as keyof typeof m.cards]),
      termTag(term),
      freshTag(isNew),
      card.under === null ? null : h('q', { lang: 'en', title: card.under.text }, card.under.text),
    ),
    h('h3', { lang: 'en' }, q.en),
    q.ja === '' ? null : h('p', { lang: 'ja' }, q.ja),
    input,
    h('div', { class: 'tw-foot' }, h('span', {}, m.free), go),
  )
}

function desk(state: HouseState, hand: Hand, chosen: HouseQuestion | undefined): HTMLElement {
  const m = t().town
  const w = WORDS[getLang()]
  if (place === null) {
    return h(
      'div',
      { class: 'tw-panel ready', role: 'tabpanel' },
      h('div', {}, h('h3', {}, ended ? w.end : w.ready), ended ? null : h('p', {}, w.readyNote)),
      ended
        ? null
        : h('button', { class: 'tw-go', type: 'button', onclick: () => { ended = true; draw() } }, m.finish),
    )
  }
  const head = typeof place === 'number' ? reasonsOf(state)[place] : state.parts.find((p) => p.card === 'but')
  const only = hand.cards.length === 1
  return h(
    'div',
    { class: `tw-panel${only ? ' only' : ''}`, role: 'tabpanel' },
    head === undefined
      ? null
      : h('p', { class: 'tw-head tw-ts' }, termTag(termOf(state, partSlot(head), head.id)), h('span', { lang: 'en', title: head.text }, head.text)),
    // 1 枚だけのときはカードを出さず、その質問の書く欄をすぐ開く
    only
      ? null
      : h(
          'div',
          { class: `tw-hand${hand.cards.length > 3 ? ' many' : ''}` },
          ...hand.cards.map((q) => cardButton(state, q, q === chosen)),
        ),
    h(
      'div',
      { class: 'tw-side' },
      chosen === undefined ? h('p', { class: 'tw-pick' }, m.pick) : writer(state, chosen),
      hand.more
        ? h('button', { class: 'tw-link tw-more', type: 'button', onclick: () => { turn += 1; picked = null; draw() } }, m.otherCards)
        : null,
    ),
  )
}

function mind(state: HouseState): HTMLElement {
  return h(
    'div',
    { class: 'tw-mind' },
    face('emma'),
    h('div', { class: 'tw-cloud' }, h('h3', {}, t().town.understood('Emma')), ...state.understood.map((item) => h('p', { lang: 'ja' }, item))),
  )
}

function draw(focus = false): void {
  const state = readHouse(records)
  if (place !== null && handOf(state, place, 0).cards.length === 0) place = neededPlace(state)
  const hand = place === null ? { cards: [], more: false } : handOf(state, place, turn)
  const chosen = hand.cards.length === 1 ? hand.cards[0] : hand.cards.find((q) => key(q) === picked)
  replace(
    app,
    tools(),
    header([h('span', { class: 'crumb' }, '／ ', h('span', {}, t().header.town))]),
    h(
      'main',
      { class: 'tw' },
      bar(state),
      h('div', { class: 'tw-scene' }, picture(state, chosen), plan(state)),
      h('div', { class: 'tw-build rooms' }, mind(state), h('div', { class: 'tw-desk' }, tabs(state, chosen), desk(state, hand, chosen))),
    ),
  )
  if (focus) app.querySelector<HTMLTextAreaElement>('.tw-input')?.focus()
}

// 見本の中のリンクはどこへも行かない
app.addEventListener('click', (event) => {
  if (event.target instanceof Element && event.target.closest('a') !== null) event.preventDefault()
})
onLangRequest((next) => {
  setLang(next)
  draw()
})

interface Hot {
  snapshot(run: () => Saved): void
  ready?(run: (data: Saved) => void): void
  data?: Saved
}
const hot = (window as unknown as { claude?: { hot?: Hot } }).claude?.hot
function start(saved: Saved = {}): void {
  open(saved.scene ?? 0)
  if (saved.records === undefined) return
  records = saved.records
  place = saved.place ?? neededPlace(readHouse(records))
  text = saved.text ?? ''
  draw()
}
hot?.snapshot(() => ({ scene, records, place, text }))
if (hot?.ready) hot.ready((data) => start(data ?? {}))
else start(hot?.data)
