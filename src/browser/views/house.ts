import {
  canDropGuess,
  canFinish,
  canRemove,
  canResize,
  canWrite,
  essayOf,
  fixedQuestion,
  guessTarget,
  HOUSE_SIZES,
  type House,
  type HouseCard,
  type HouseQuestion,
  type HouseRecord,
  type HouseSize,
  type HouseState,
  type HouseWriting,
  handCard,
  isWaiting,
  nextFinishing,
  nextPlace,
  type Place,
  paragraphCount,
  partOf,
  partSlot,
  phaseOf,
  placeOf,
  placesOf,
  questionFor,
  type RoomHand,
  readHouse,
  reasonsOf,
  roleOf,
  roomHand,
  roomTerms,
  SIZE_RULE,
  termOf,
} from '../../shared/house.js'
import { routeHash } from '../../shared/route.js'
import { diffWords } from '../../shared/word-diff.js'
import {
  deleteHouse,
  dropGuess,
  moveIn,
  readTown,
  removePart,
  reopenHouse,
  resizeHouse,
  retellHouse,
  sendGuess,
  writeHouse,
} from '../api.js'
import { h, replace } from '../dom.js'
import { t } from '../i18n.js'
import { errorBox, errorText, header, working } from '../ui.js'
import { STATIC_VIEW, type View } from '../view.js'
import { building } from './building.js'
import {
  cardLabel,
  essayNode,
  essayText,
  face,
  freshTag,
  marked,
  placeTerm,
  planRows,
  residentName,
  roleClass,
  termTag,
  todoText,
} from './house-parts.js'
import { home, person, plot } from './town-art.js'

/**
 * 1 軒の家（`docs/plans/archive/essay-town.md`）: 大きさを選ぶ → 建てる（意見・カード・予想・返事・仕上げ）→ 言い返し → 引っ越し。
 * 今どこかは記録から決まる（`phaseOf`）。画面だけが持つのは、選んだカード・見せている返事・書きかけ。
 */

const MAX_TEXT = 600
type WriteRecord = Extract<HouseRecord, { type: 'write' }>

/** 返事を待っている家。画面を離れて戻っても、続きを待てるようにする。 */
const inflight = new Map<number, Promise<House>>()

interface Draft {
  card: HouseCard
  target: number | null
  replaces: number | null
  text: string
}

const draftKey = (id: number) => `esl-writing.house.${id}`

function loadDraft(id: number): Draft | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(draftKey(id)) ?? 'null')
    return typeof value === 'object' && value !== null && 'card' in value ? (value as Draft) : null
  } catch {
    return null
  }
}

function storeDraft(id: number, draft: Draft | null): void {
  try {
    if (draft === null || draft.text.trim() === '') localStorage.removeItem(draftKey(id))
    else localStorage.setItem(draftKey(id), JSON.stringify(draft))
  } catch {
    // 覚えられなくても、この画面を開いている間は書ける
  }
}

export function renderHouse(app: HTMLElement, id: number): View {
  let alive = true
  const main = h('main', { class: 'tw' }, h('p', { class: 'boot' }, t().loading))
  const remove = h(
    'button',
    { class: 'tw-bar-link', type: 'button', hidden: true },
    t().town.deleteHouse,
  )
  replace(
    app,
    header(
      [
        h(
          'span',
          { class: 'crumb' },
          '／ ',
          h('a', { href: routeHash({ name: 'town' }) }, t().header.town),
        ),
      ],
      [remove],
    ),
    main,
  )
  readTown().then(
    ({ houses }) => {
      if (!alive) return
      const house = houses.find((x) => x.id === id)
      if (house !== undefined) {
        const first = !houses.some((x) => x.finishedAt !== null)
        remove.addEventListener('click', () => confirmDelete(app, house, () => alive))
        createHouse(main, remove, house, first, () => alive)
        return
      }
      replace(
        main,
        h(
          'p',
          { class: 'boot' },
          t().town.missing,
          ' ',
          h('a', { href: routeHash({ name: 'town' }) }, t().town.toTown),
        ),
      )
    },
    (e: unknown) => {
      if (alive) replace(main, errorBox(e))
    },
  )
  return {
    ...STATIC_VIEW,
    dispose() {
      alive = false
    },
  }
}

/** 家を消す前に確かめる。描き直される `main` の外に置き、返事が届いても窓は閉じない。 */
function confirmDelete(app: HTMLElement, { id, topic }: House, isAlive: () => boolean): void {
  const m = t().town
  const message = h('p', { class: 'error', role: 'alert' })
  const cancel = h('button', { class: 'tw-go', type: 'button' }, m.cancel)
  const ok = h('button', { class: 'tw-link', type: 'button' }, m.deleteOk)
  const dialog = h(
    'dialog',
    { class: 'tw tw-modal tw-delete', 'aria-labelledby': 'tw-delete' },
    h('h2', { id: 'tw-delete' }, m.deleteConfirm),
    h('div', {}, face(topic.resident), h('b', {}, residentName(topic.resident))),
    h('p', { class: 'tw-q' }, topic.question),
    h('p', { class: 'tw-ja' }, m.deleteNote),
    message,
    h('div', { class: 'tw-foot' }, ok, cancel),
  )
  cancel.addEventListener('click', () => dialog.close())
  dialog.addEventListener('close', () => dialog.remove())
  ok.addEventListener('click', async () => {
    ok.disabled = true
    try {
      await deleteHouse(id)
      storeDraft(id, null)
      if (isAlive()) location.hash = routeHash({ name: 'town' })
    } catch (e) {
      ok.disabled = false
      replace(message, m.failed(errorText(e)))
    }
  })
  app.append(dialog)
  dialog.showModal()
  cancel.focus()
}

function createHouse(
  main: HTMLElement,
  remove: HTMLElement,
  initial: House,
  firstHouse: boolean,
  isAlive: () => boolean,
): void {
  const m = t().town
  let house = initial
  let state = readHouse(house.records)
  const { topic } = house
  const name = residentName(topic.resident)

  /** 開いている部屋（null = 全部そろった）と、「ほかの質問」を押した回数。 */
  let place: Place | null = nextPlace(state, null)
  let turn = 0
  let hand: RoomHand = { cards: [], more: false }
  /** 書く文（カードを選ぶ・書き直す・順番の決まっている文）。 */
  let writing: Omit<HouseWriting, 'text'> | null = null
  let text = ''
  /** 見せている返事。 */
  let reply: WriteRecord | null = null
  /** 仕上げに進んだか。 */
  // 「直す」で開けた家は、もう一度読んでもらうまで部屋から始める
  const last = house.records.findLast((r) => r.type === 'reopen' || r.type === 'retell')
  let finishing = last?.type !== 'reopen' && state.parts.some((p) => p.card === 'hook')
  let busy = false
  let error = ''

  const saved: Draft | null = loadDraft(house.id) ?? house.pending
  if (saved !== null && canWrite(state, saved)) {
    writing = { card: saved.card, target: saved.target, replaces: saved.replaces }
    text = saved.text
    if (saved.card === 'hook') finishing = true
    if (saved.replaces === null) place = placeOf(state, saved) ?? place
  }

  function setHouse(next: House): void {
    house = next
    state = readHouse(house.records)
    error = ''
  }

  /** 今の部屋がそろっていれば、次に要る部屋を開く。 */
  function moveOn(): void {
    place = nextPlace(state, place)
    turn = 0
  }

  /** AI を呼ばない変更。 */
  async function change(run: () => Promise<House>): Promise<void> {
    if (busy) return
    busy = true
    draw()
    try {
      setHouse(await run())
      moveOn()
      writing = null
      text = ''
    } catch (e) {
      error = m.failed(errorText(e))
    }
    busy = false
    if (isAlive()) draw()
  }

  /** 返事を待つ（画面を離れて戻ったときも、同じものを待つ）。 */
  async function wait(request: Promise<House>, sent: string | null): Promise<void> {
    busy = true
    draw()
    const known = house.records.length
    try {
      setHouse(await request)
      const last = house.records.at(-1)
      if (last?.type === 'write' && house.records.length > known) {
        reply = last
        // 建たなかった文は、直して送れるように残す
        if (last.reply.text !== '') {
          storeDraft(house.id, null)
          writing = null
          text = ''
          moveOn()
        }
      }
    } catch (e) {
      const latest = await readTown().then(
        (s) => s.houses.find((x) => x.id === house.id),
        () => undefined,
      )
      const kept = sent !== null && latest?.pending?.text === sent
      if (latest !== undefined && latest.records.length !== house.records.length) setHouse(latest)
      error = kept ? m.savedOnly(errorText(e)) : m.failed(errorText(e))
    }
    busy = false
    if (isAlive()) draw()
  }

  function track(request: Promise<House>): Promise<House> {
    inflight.set(house.id, request)
    const done = () => {
      if (inflight.get(house.id) === request) inflight.delete(house.id)
    }
    request.then(done, done)
    return request
  }

  function submit(): void {
    const value = text.trim()
    if (busy || writing === null || value === '') return
    void wait(track(writeHouse(house.id, { ...writing, text: value }, house.records.length)), value)
  }

  /** 結論まで書いてあるか（直しに戻ったとき）。 */
  const isFixing = () => phaseOf(state) === 'retell'
  const goLabel = () => (isFixing() ? m.fixed : m.finish)

  function toFinish(): void {
    finishing = true
    writing = null
    text = ''
    draw()
  }

  // --- 上の帯 ---------------------------------------------------------------

  /** `ready` = 下の欄に「仕上げへ」を出している（帯には出さない）。 */
  function bar(ready = false): HTMLElement {
    const phase = phaseOf(state)
    const building = phase !== 'size' && phase !== 'done'
    const todo = building && state.parts.length > 0 ? todoText(state, place) : null
    const other = state.size === 'two' ? 'three' : state.size === 'three' ? 'two' : null
    const resize =
      building && !finishing && other !== null && canResize(state, other)
        ? h(
            'button',
            {
              class: 'tw-bar-link',
              type: 'button',
              disabled: busy,
              onclick: () => void change(() => resizeHouse(house.id, other)),
            },
            m.resize[other],
          )
        : null
    // 書き直しに部屋へ戻ったあとは、残りの仕上げか、もう一度読んでもらう所へ進む
    const go =
      building && !finishing && canFinish(state) && reply === null && !ready
        ? h(
            'button',
            { class: 'tw-go', type: 'button', disabled: busy, onclick: toFinish },
            goLabel(),
          )
        : null
    return h(
      'div',
      { class: 'tw-bar' },
      h('b', { lang: 'en' }, topic.question),
      h('span', { lang: 'ja' }, topic.ja),
      todo === null ? null : h('small', {}, todo),
      resize,
      state.size === null ? null : h('em', {}, m.result(paragraphCount(state))),
      go,
    )
  }

  // --- 大きさを選ぶ ----------------------------------------------------------

  function sizeOption(size: HouseSize): HTMLElement {
    const rooms = SIZE_RULE[size].reasons
    const bodies =
      size === 'one'
        ? [h('li', { class: 'tw-ts' }, m.body, h('small', {}, m.bodyOne))]
        : Array.from({ length: rooms }, (_, i) =>
            h('li', { class: 'tw-ts' }, m.bodyNumber(i + 1), h('small', {}, m.room(i + 1))),
          )
    return h(
      'div',
      { class: 'tw-size' },
      plot(size),
      h(
        'div',
        {},
        size === 'one' && firstHouse ? h('i', {}, m.firstPick) : null,
        h('h2', {}, m.sizes[size]),
        h('p', { class: 'tw-count' }, m.paragraphs(SIZE_RULE[size].paragraphs)),
        h(
          'ol',
          {},
          h('li', { class: 'tw-intro' }, m.intro, h('small', {}, m.introPlace)),
          ...bodies,
          h('li', { class: 'tw-cs' }, m.conclusion, h('small', {}, m.conclusionPlace)),
        ),
        h('p', {}, m.sizeNotes[size]),
        h(
          'button',
          {
            class: 'tw-go',
            type: 'button',
            disabled: busy,
            onclick: () => void change(() => resizeHouse(house.id, size)),
          },
          m.chooseSize,
        ),
      ),
    )
  }

  // --- 家と設計図 ------------------------------------------------------------

  function plan(fresh: number | null): HTMLElement {
    const rows = planRows(state)
    return h(
      'aside',
      { class: 'tw-plan' },
      h('h2', {}, m.blueprint),
      rows.length === 0 ? h('p', { class: 'tw-ja' }, m.blueprintEmpty) : null,
      h(
        'ul',
        {},
        ...rows.map(({ part, label, term, depth }) =>
          h(
            'li',
            {
              class: `${roleClass(roleOf(state, partSlot(part)))} tw-d${Math.min(depth, 3)}${part.id === fresh ? ' now' : ''}`,
              'data-part': part.id,
            },
            h(
              'button',
              {
                type: 'button',
                disabled: busy || state.movedIn,
                title: m.rewrite,
                onclick: () => rewrite(part.id),
              },
              h('small', {}, label, term === '' ? null : h('b', {}, term)),
              h('span', { lang: 'en' }, part.text),
            ),
            canRemove(state, part.id)
              ? h(
                  'button',
                  {
                    class: 'tw-x',
                    type: 'button',
                    disabled: busy,
                    title: m.remove,
                    'aria-label': m.remove,
                    onclick: () => void change(() => removePart(house.id, part.id)),
                  },
                  '×',
                )
              : null,
          ),
        ),
      ),
    )
  }

  function rewrite(part: number): void {
    const target = partOf(state, part)
    if (target === undefined) return
    reply = null
    writing = { card: target.card, target: target.parent, replaces: part }
    text = target.text
    error = ''
    draw()
  }

  function sceneBox(cards: boolean): HTMLElement {
    const built = reply !== null && reply.reply.text !== ''
    const fresh = built
      ? (reply?.replaces ?? house.records.findLastIndex((r) => r.type === 'write'))
      : null
    const art = building(state, {
      target: writing?.replaces === null ? writing.target : null,
      picked: cards && typeof place === 'number' ? place : null,
      fresh,
      finishing: finishing && reply === null,
    })
    const box = h('div', { class: 'tw-scene' }, art, plan(fresh))
    // 家の部分と設計図の文は、片方に重ねるともう片方も光る
    const light = (event: Event, on: boolean) => {
      const owner = event.target instanceof Element ? event.target.closest('[data-part]') : null
      if (owner === null) return
      const selector = `[data-part="${owner.getAttribute('data-part')}"]`
      for (const el of box.querySelectorAll(selector)) el.classList.toggle('hot', on)
    }
    box.addEventListener('mouseover', (event) => light(event, true))
    box.addEventListener('mouseout', (event) => light(event, false))
    return box
  }

  // --- 下の欄 ---------------------------------------------------------------

  /** 住人と、分かったこと（増えた分を光らせる）。 */
  function mind(highlight = false): HTMLElement {
    const before = new Set(state.understoodBefore)
    const items = state.understood
    return h(
      'div',
      { class: 'tw-mind' },
      face(topic.resident),
      h(
        'div',
        { class: 'tw-cloud' },
        items.length === 0
          ? h('p', { class: 'tw-big', lang: 'en' }, fixedQuestion('opinion').en)
          : h('h3', {}, m.understood(name)),
        ...items.map((item) =>
          h('p', { lang: 'ja', class: highlight && !before.has(item) ? 'now' : '' }, item),
        ),
      ),
    )
  }

  /** 書く欄。 */
  function writer(options: {
    title: string
    /** 題の上に出す、選んだカードの札。 */
    head?: HTMLElement
    note?: string
    noteLang?: string
    button: string
    hint?: string
    links?: (HTMLElement | null)[]
    onSend?: () => void
  }): HTMLElement {
    const send = options.onSend ?? submit
    const input = h('textarea', {
      class: 'tw-input',
      lang: 'en',
      rows: 2,
      maxlength: MAX_TEXT,
      spellcheck: 'false',
      'aria-label': m.input,
    })
    input.value = text
    input.readOnly = busy
    const button = h('button', { class: 'tw-go', type: 'button' })
    replace(button, busy ? working(m.reading) : options.button)
    const sync = () => {
      button.disabled = busy || text.trim() === ''
    }
    input.addEventListener('input', () => {
      text = input.value
      if (writing !== null) storeDraft(house.id, { ...writing, text })
      sync()
    })
    input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.isComposing) return
      event.preventDefault()
      if (!button.disabled) send()
    })
    button.addEventListener('click', send)
    sync()
    return h(
      'div',
      { class: 'tw-write' },
      options.head ?? null,
      h('h3', { lang: 'en' }, options.title),
      options.note === undefined || options.note === ''
        ? null
        : h('p', { lang: options.noteLang ?? null }, options.note),
      input,
      h(
        'div',
        { class: 'tw-foot' },
        h('span', {}, options.hint ?? m.free),
        ...(options.links ?? []),
        button,
      ),
      error === '' ? null : h('p', { class: 'error', role: 'alert' }, error),
    )
  }

  const link = (label: string, onclick: () => void) =>
    h('button', { class: 'tw-link', type: 'button', disabled: busy, onclick }, label)

  /** 順番の決まっている文（意見・部屋の文・仕上げ）。 */
  function fixedDesk(card: 'opinion' | 'room' | 'hook' | 'thesis' | 'conclusion'): HTMLElement[] {
    const target =
      card === 'room' ? (state.parts.find((p) => p.card === 'opinion')?.id ?? null) : null
    if (writing?.card !== card || writing.replaces !== null) {
      writing = { card, target, replaces: null }
      text = ''
    }
    const last = card === 'conclusion' ? m.submitRoof : card === 'thesis' ? m.submitDoor : m.submit
    const isFinishing = card !== 'opinion' && card !== 'room'
    return [
      isFinishing ? finishList(card) : mind(),
      writer({
        title: card === 'opinion' ? m.steps.opinion : fixedQuestion(card).en,
        ...(card === 'opinion'
          ? {}
          : {
              head: h(
                'div',
                { class: `tw-chosen ${roleClass(roleOf(state, { card, target }))}` },
                h('span', {}, m.parts[card]),
                termTag(termOf(state, { card, target })),
              ),
            }),
        note: card === 'opinion' ? '' : m.steps[card],
        button: card === 'opinion' ? m.submitSign : last,
        links: isFinishing
          ? [
              link(m.toRooms, () => {
                finishing = false
                writing = null
                text = ''
                draw()
              }),
            ]
          : [],
      }),
    ]
  }

  function finishList(now: HouseCard): HTMLElement {
    const steps = ['hook', 'thesis', 'conclusion'] as const
    const at = steps.indexOf(now as (typeof steps)[number])
    return h(
      'ol',
      { class: 'tw-steps' },
      ...steps.map((s, i) =>
        h(
          'li',
          {
            class: `${roleClass(roleOf(state, { card: s, target: null }))}${i < at ? ' ok' : i === at ? ' on' : ''}`,
          },
          h('b', {}, m.parts[s]),
          termTag(termOf(state, { card: s, target: null })),
        ),
      ),
    )
  }

  function guessDesk(target: number): HTMLElement[] {
    const index = reasonsOf(state).findIndex((r) => r.id === target)
    // 書き直しの途中だった文を、予想の欄に持ち込まない
    if (writing !== null) {
      writing = null
      text = ''
    }
    const send = (value: string) => void change(() => sendGuess(house.id, target, value))
    return [
      mind(),
      writer({
        title: m.guessTitle(name),
        note: `${placeTerm(state, index)}: ${partOf(state, target)?.text ?? ''}`,
        button: m.guessSend(name),
        hint: m.guessHint,
        links: [link(m.skip, () => send(''))],
        onSend: () => send(text.trim()),
      }),
    ]
  }

  const cardRole = (q: HouseQuestion) => roleClass(roleOf(state, q))
  const cardKind = (q: HouseQuestion) =>
    h(
      'span',
      { class: 'tw-kind' },
      q.card in m.cards ? m.cards[q.card as keyof typeof m.cards] : '',
    )

  /** 開いている部屋の手札を決める。1 枚だけなら、はじめから選んでおく。 */
  function dealCards(): void {
    if (writing !== null && !canWrite(state, writing)) writing = null
    if (place !== null && roomHand(state, place).cards.length === 0) place = nextPlace(state, null)
    hand = place === null ? { cards: [], more: false } : roomHand(state, place, turn)
    const isWriting = (q: HouseQuestion) => writing?.card === q.card && writing.target === q.target
    if (writing !== null && !hand.cards.some(isWriting)) {
      // 書きかけのカードが手札に無ければ、先頭に出す（読み直したとき）
      const { card, target } = writing
      if (target === null || placeOf(state, writing) !== place) writing = null
      else hand.cards.splice(0, 1, questionFor(state, { card, target }))
    }
    const [only, second] = hand.cards
    if (only !== undefined && second === undefined) {
      writing = { card: only.card, target: only.target, replaces: null }
    }
  }

  /** 部屋のタブ（名前と、`TS S1 D1 S2 D2` の進み）。 */
  function tab(value: Place, now: string): HTMLElement {
    const terms = value === 'other' ? [] : roomTerms(state, value)
    const isNew =
      value === 'other'
        ? !state.parts.some((p) => p.card === 'but')
        : value >= reasonsOf(state).length
    // 部屋は札（TS1・コーナーは S1）が名前になる
    const label = value === 'other' ? m.otherSide : ''
    const full = roomHand(state, value).cards.length === 0
    const color = (term: string) =>
      term.startsWith('TS') ? 'tw-ts' : term.startsWith('S') ? 'tw-rs' : 'tw-ex'
    return h(
      'button',
      {
        type: 'button',
        class: isNew ? 'tw-tab fresh' : 'tw-tab',
        'aria-pressed': String(value === place),
        disabled: busy || full,
        onclick: () => {
          if (value === place) return
          // 部屋を替えても、書きかけの文は残す
          place = value
          turn = 0
          writing = null
          error = ''
          draw()
        },
      },
      label === '' && !isNew ? null : h('b', {}, isNew ? `＋ ${label}`.trim() : label),
      value === 'other'
        ? isNew
          ? h('small', {}, m.optional)
          : null
        : h(
            'span',
            {},
            ...terms.map(({ term, done }) =>
              h(
                'i',
                {
                  class: `${color(term)}${done ? ' done' : ''}${value === place && term === now ? ' now' : ''}`,
                },
                term,
              ),
            ),
          ),
      full ? h('b', { class: 'tw-ok', role: 'img', 'aria-label': m.roomDone }, '✓') : null,
    )
  }

  /** 自分の質問を消す。書きかけの文は残す。 */
  async function dropOwn(target: number): Promise<void> {
    const kept = { writing: writing?.card === 'own' ? null : writing, text }
    await change(() => dropGuess(house.id, target))
    if (error !== '') return
    writing = kept.writing
    text = kept.text
    if (!isAlive()) return
    draw()
    // 消した質問で覚えていた書きかけを、今のカードに付け替える
    if (writing !== null) storeDraft(house.id, { ...writing, text })
  }

  function cardButton(q: HouseQuestion, chosen: boolean): HTMLElement {
    const label = cardLabel(state, handCard(state, q))
    const card = h(
      'button',
      {
        type: 'button',
        class: `tw-card ${cardRole(q)}${q.card === 'own' ? ' mine' : ''}${chosen ? ' up' : ''}`,
        'aria-pressed': String(chosen),
        disabled: busy,
        onclick: () => {
          // カードを選び直しても、書きかけの文は残す
          writing = { card: q.card, target: q.target, replaces: null }
          error = ''
          draw()
        },
      },
      h('small', {}, cardKind(q), termTag(label.term)),
      label.under === '' ? null : h('small', {}, label.under),
      h('b', { lang: 'en' }, q.en),
      h('span', { lang: 'ja' }, q.ja),
    )
    if (q.card !== 'own' || !canDropGuess(state, q.target)) return card
    return h(
      'div',
      { class: 'tw-own-card' },
      card,
      h(
        'button',
        {
          class: 'tw-x',
          type: 'button',
          disabled: busy,
          title: m.dropGuess,
          'aria-label': m.dropGuess,
          onclick: () => void dropOwn(q.target),
        },
        '×',
      ),
    )
  }

  /** 書く欄の上に出す、選んだカードの札。 */
  function chosenHead(q: HouseQuestion): HTMLElement {
    const card = handCard(state, q)
    const { term, fresh } = cardLabel(state, card)
    return h(
      'div',
      { class: `tw-chosen ${cardRole(q)}` },
      cardKind(q),
      termTag(term),
      freshTag(fresh),
      card.under === null ? null : h('q', { lang: 'en', title: card.under.text }, card.under.text),
    )
  }

  /** 部屋を選び、その部屋のカードに答える。 */
  function cardsDesk(): HTMLElement[] {
    const { cards } = hand
    const chosen = cards.find((q) => writing?.card === q.card && writing.target === q.target)
    const now = chosen === undefined ? '' : termOf(state, chosen)
    const tabs = h(
      'div',
      { class: 'tw-tabs', role: 'group', 'aria-label': m.rooms },
      ...placesOf(state).map((value) => tab(value, now)),
    )
    const work = (...body: (HTMLElement | null)[]) => [
      mind(),
      h('div', { class: 'tw-work' }, tabs, ...body),
    ]
    // 全部の部屋がそろったとき
    if (place === null) {
      // まだ書き足せる所（いっぱいの部屋は選べない）
      const open = placesOf(state).filter((x) => roomHand(state, x).cards.length > 0)
      const other = open.length > 0 ? m.readyOther : ''
      const more = open.some((x) => x !== 'other') ? m.readyRooms : other
      const note = isFixing() ? m.fixingNote(name) : more
      return work(
        h(
          'div',
          { class: 'tw-panel ready' },
          h(
            'div',
            {},
            h('h3', {}, isFixing() ? m.fixing : m.ready),
            note === '' ? null : h('p', {}, note),
          ),
          h(
            'button',
            { class: 'tw-go', type: 'button', disabled: busy, onclick: toFinish },
            goLabel(),
          ),
          error === '' ? null : h('p', { class: 'error', role: 'alert' }, error),
        ),
      )
    }
    const head =
      place === 'other' ? state.parts.find((p) => p.card === 'but') : reasonsOf(state)[place]
    const others = hand.more
      ? link(m.otherCards, () => {
          turn += 1
          writing = null
          draw()
        })
      : null
    return work(
      h(
        'div',
        { class: 'tw-panel' },
        head === undefined
          ? null
          : h(
              'p',
              { class: `tw-head ${roleClass(roleOf(state, partSlot(head)))}` },
              termTag(termOf(state, partSlot(head), head.id)),
              h('span', { lang: 'en', title: head.text }, head.text),
            ),
        h(
          'div',
          { class: cards.length > 3 ? 'tw-hand many' : 'tw-hand' },
          ...cards.map((q) => cardButton(q, q === chosen)),
        ),
        chosen === undefined
          ? h(
              'div',
              { class: 'tw-write' },
              h('p', { class: 'tw-pick' }, m.pick),
              others === null ? null : h('div', { class: 'tw-foot' }, others),
              error === '' ? null : h('p', { class: 'error', role: 'alert' }, error),
            )
          : writer({
              title: chosen.en,
              head: chosenHead(chosen),
              button: m.submit,
              links: others === null ? [] : [others],
            }),
      ),
    )
  }

  function rewriteDesk(part: number): HTMLElement[] {
    const row = planRows(state).find((r) => r.part.id === part)
    const label = [row?.label, row?.term].filter(Boolean).join(' ')
    return [
      mind(),
      writer({
        title: m.rewriting(label),
        button: m.submit,
        links: [
          link(m.cancel, () => {
            writing = null
            text = ''
            storeDraft(house.id, null)
            draw()
          }),
        ],
      }),
    ]
  }

  /** 返事: 住人のひとことと、先生から。 */
  function replyDesk(record: WriteRecord): HTMLElement[] {
    const r = record.reply
    const built = r.text !== ''
    const diff = diffWords(record.text, [r.text])
    const row = (label: string, lang: string, ...body: (Node | string)[]) => [
      h('dt', {}, label),
      h('dd', { lang }, ...body),
    ]
    const next = h(
      'button',
      {
        class: 'tw-go',
        type: 'button',
        onclick: () => {
          reply = null
          draw()
        },
      },
      built ? m.next : m.again,
    )
    queueMicrotask(() => next.focus({ preventScroll: true }))
    return [
      mind(true),
      h(
        'div',
        { class: 'tw-reply' },
        // 返事が長くても「次へ」が見えるよう、上に置く
        h('div', { class: 'tw-say-row' }, h('p', { class: 'tw-say', lang: 'en' }, r.say), next),
        h(
          'div',
          { class: 'tw-teach' },
          h('h3', {}, m.teacher),
          h(
            'dl',
            {},
            ...row(m.wrote, 'en', ...(built ? marked(diff.before, 'del') : [record.text])),
            ...(built ? row(m.corrected, 'en', ...marked(diff.after[0] ?? [], 'ins')) : []),
            ...(r.comment === '' ? [] : row(built ? m.good : m.hint, 'ja', r.comment)),
            ...r.tips.flatMap((tip) => row(m.tip, 'ja', tip)),
            ...(r.words.length === 0
              ? []
              : row(
                  m.words,
                  'ja',
                  h(
                    'span',
                    { class: 'tw-words' },
                    ...r.words.map((w) => h('span', {}, h('b', { lang: 'en' }, w.en), ` ${w.ja}`)),
                  ),
                )),
            ...(r.guess === '' ? [] : row(m.yourGuess, 'en', r.guess)),
          ),
        ),
      ),
    ]
  }

  // --- 言い返しと引っ越し ------------------------------------------------------

  function bigHouse(moved: boolean): HTMLElement {
    return h(
      'div',
      { class: 'tw-big-house' },
      home(state, house.id),
      state.parts.some((p) => p.card === 'but') ? h('span', { class: 'tw-part-but' }) : null,
      state.parts.some((p) => p.card === 'answer') ? h('span', { class: 'tw-part-answer' }) : null,
      person(topic.resident),
      h('b', { class: 'tw-owner' }, name),
      moved ? h('p', { class: 'tw-say', lang: 'en' }, m.thanks) : null,
    )
  }

  const actionButton = (label: string, waiting: string, run: () => void) =>
    h(
      'button',
      { class: 'tw-go', type: 'button', disabled: busy, onclick: run },
      busy ? working(waiting) : label,
    )
  const askRetell = () => void wait(track(retellHouse(house.id)), null)
  const errorLine = () => (error === '' ? null : h('p', { class: 'error', role: 'alert' }, error))
  const backToRooms = () => {
    finishing = false
    writing = null
    text = ''
    draw()
  }

  function retellPage(): HTMLElement {
    const { retell } = state
    const move = () => void change(() => moveIn(house.id))
    if (retell === null) {
      return h(
        'div',
        { class: 'tw-done' },
        bigHouse(false),
        h(
          'div',
          { class: 'tw-sheet' },
          h('h2', {}, m.retellReady),
          essayNode(essayOf(state)),
          h(
            'div',
            { class: 'tw-foot start' },
            actionButton(m.retellAsk(name), m.retelling, askRetell),
            link(m.toRooms, backToRooms),
            error === '' ? null : link(m.skipRetell, move),
          ),
          errorLine(),
        ),
      )
    }
    return h(
      'div',
      { class: 'tw-done' },
      bigHouse(false),
      h(
        'div',
        { class: 'tw-sheet' },
        h('h2', {}, m.heard(name)),
        h('p', { class: 'tw-say', lang: 'en' }, retell.say),
        h('h3', {}, m.remembered),
        h(
          'dl',
          {},
          ...retell.rooms.flatMap((room) => [
            h(
              'dt',
              {},
              placeTerm(
                state,
                reasonsOf(state).findIndex((r) => r.id === room.id),
              ),
            ),
            h('dd', { lang: 'ja' }, room.ja),
          ]),
        ),
        h('h3', {}, m.matches),
        h(
          'div',
          { class: 'tw-foot start' },
          h('button', { class: 'tw-go', type: 'button', disabled: busy, onclick: move }, m.yes),
          link(m.no, backToRooms),
        ),
        errorLine(),
      ),
    )
  }

  /** 完成した家を部屋に戻して、どの文でも書き直せるようにする。 */
  const reopen = () => {
    finishing = false
    void change(() => reopenHouse(house.id))
  }

  function donePage(): HTMLElement {
    const essay = essayOf(state)
    const note = h('span', { role: 'status' })
    const copy = h('button', { class: 'tw-go', type: 'button' }, m.copy)
    copy.addEventListener('click', () => {
      navigator.clipboard.writeText(essayText(essay)).then(
        () => replace(note, m.copied),
        () => replace(note, m.copyFailed),
      )
    })
    const notes = state.retell?.notes ?? []
    const polished = (state.retell?.sentences ?? []).length > 0
    return h(
      'div',
      { class: 'tw-finished' },
      h(
        'div',
        { class: 'tw-done' },
        bigHouse(true),
        h(
          'div',
          { class: 'tw-sheet' },
          h('h2', { lang: 'en' }, topic.question),
          essayNode(essay),
          h(
            'div',
            { class: 'tw-foot start' },
            copy,
            polished ? null : actionButton(m.polish, m.retelling, askRetell),
            h(
              'button',
              { class: 'tw-go sub', type: 'button', disabled: busy, onclick: reopen },
              m.fix,
            ),
            h('a', { class: 'tw-link', href: routeHash({ name: 'town' }) }, m.toTown),
            note,
          ),
          errorLine(),
        ),
      ),
      notes.length === 0
        ? null
        : h(
            'div',
            { class: 'tw-notes' },
            h('h3', {}, m.notes),
            ...notes.map((n) => h('p', { lang: 'ja' }, n)),
          ),
    )
  }

  // --- 描く -----------------------------------------------------------------

  /** カードを選ぶ所か（返事・書き直し・予想・順番の決まっている文ではない）。 */
  function isPicking(): boolean {
    if (reply !== null || (writing !== null && writing.replaces !== null)) return false
    const phase = phaseOf(state)
    if (phase === 'opinion' || phase === 'room' || phase === 'guess') return false
    return !(finishing && canFinish(state) && nextFinishing(state) !== null)
  }

  function desk(current: HouseState): HTMLElement[] {
    if (reply !== null) return replyDesk(reply)
    if (writing !== null && writing.replaces !== null) return rewriteDesk(writing.replaces)
    const phase = phaseOf(current)
    if (phase === 'opinion' || phase === 'room') return fixedDesk(phase)
    if (phase === 'guess') return guessDesk(guessTarget(current)?.id ?? -1)
    const next = nextFinishing(current)
    if (finishing && canFinish(current) && next !== null) return fixedDesk(next)
    return cardsDesk()
  }

  function draw(): void {
    // まだ始めていない住人のお題は、街の「また今度」で飛ばす。
    remove.hidden = isWaiting(house)
    const phase = phaseOf(state)
    if (phase === 'done') {
      replace(main, donePage())
      return
    }
    if (phase === 'size') {
      replace(
        main,
        bar(),
        h(
          'div',
          { class: 'tw-sizes' },
          h('h1', {}, m.sizeTitle),
          h('div', {}, ...HOUSE_SIZES.map(sizeOption)),
          errorLine(),
        ),
      )
      return
    }
    if (phase === 'retell' && finishing && reply === null && writing === null) {
      replace(main, retellPage())
      return
    }
    const picking = isPicking()
    if (picking) dealCards()
    const body = desk(state)
    replace(
      main,
      bar(picking && place === null),
      sceneBox(picking),
      h('div', { class: picking ? 'tw-build rooms' : 'tw-build' }, ...body),
    )
    const list = main.querySelector('.tw-plan')
    const now = list?.querySelector('.now')
    if (list && now) {
      const gap = now.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom
      if (gap > 0) list.scrollTop += gap + 16
    }
    const input = main.querySelector<HTMLTextAreaElement>('.tw-input')
    if (input !== null && !busy) {
      input.focus({ preventScroll: true })
      input.setSelectionRange(input.value.length, input.value.length)
    }
  }

  const running = inflight.get(house.id)
  if (running === undefined) draw()
  else void wait(running, null)
}
