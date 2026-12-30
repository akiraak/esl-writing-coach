import {
  type House,
  isResident,
  isWaiting,
  needsHouseTopics,
  RESIDENTS,
  readHouse,
  wordsWritten,
} from '../../shared/house.js'
import { routeHash } from '../../shared/route.js'
import { LOTS_PER_STREET, streetsOf, WAITING_SHOWN } from '../../shared/town-layout.js'
import { addOwnHouse, readTown, skipHouse, stockTown, type TownState } from '../api.js'
import { h, replace } from '../dom.js'
import { t } from '../i18n.js'
import { errorBox, errorText, header, working } from '../ui.js'
import { STATIC_VIEW, type View } from '../view.js'
import { face, residentLife, residentName } from './house-parts.js'
import { home, icon, person } from './town-art.js'

/** エッセイの街（`docs/plans/archive/essay-town.md`）: 建てた家と、お題を持って待っている住人。 */

const MAX_TOPIC = 300
/** これより長いお題は、カードに 2 行で収まるように字を小さくする。 */
const LONG_TOPIC = 60

const note = (...body: (Node | string)[]) => h('p', { class: 'tw-note' }, ...body)

function lot(house: House) {
  const m = t().town
  const done = house.finishedAt !== null
  const name = residentName(house.topic.resident)
  const label = `${name} · ${house.topic.question} · ${done ? m.reread : m.resume}`
  const state = done ? readHouse(house.records) : null
  return h(
    'a',
    {
      class: `tw-lot ${state?.size ?? 'unfinished'}`,
      href: routeHash({ name: 'house', id: house.id }),
      title: label,
      'aria-label': label,
    },
    home(state, house.id),
    h('b', {}, icon(done ? 'book' : 'pencil'), done ? name : `${name} · ${m.resume}`),
  )
}

export function renderTown(app: HTMLElement): View {
  const m = t().town
  let alive = true
  let request = 0
  let page = 0
  let seated: number[] = []
  const street = h('div', { class: 'tw-street' })
  const nav = h('nav', { class: 'tw-streets', 'aria-label': m.street })
  const stats = h('span')
  const plaza = h('div', { class: 'tw-plaza' })
  const visitors = h('div', { class: 'tw-visitors', 'aria-live': 'polite' }, note(t().loading))
  const own = ownForm()
  const map = h(
    'div',
    { class: 'tw-town' },
    h('div', { class: 'tw-title' }, h('h1', {}, m.title), stats),
    nav,
    h(
      'button',
      { class: 'tw-custom', type: 'button', onclick: () => own.showModal() },
      icon('pencil'),
      m.own,
    ),
    street,
    plaza,
    visitors,
    own,
  )
  replace(
    app,
    header([h('span', { class: 'crumb' }, '／ ', h('b', {}, t().header.town))]),
    h('main', { class: 'tw tw-map' }, map),
  )

  /** 待っている 1 人のカードと、広場の絵。片方に重ねるともう片方も目立つ。 */
  function visitor(house: House): { card: HTMLElement; stand: HTMLElement } {
    const { question, ja, resident } = house.topic
    const message = h('p', { class: 'error' })
    const later = h('button', { class: 'tw-link', type: 'button' }, m.later)
    later.addEventListener('click', async () => {
      later.disabled = true
      try {
        await skipHouse(house.id)
        if (alive) await load()
      } catch (e) {
        later.disabled = false
        replace(message, m.failed(errorText(e)))
      }
    })
    const build = h(
      'a',
      { class: 'tw-go', href: routeHash({ name: 'house', id: house.id }) },
      icon('cottage'),
      m.build,
    )
    const name = residentName(resident)
    const card = h(
      'article',
      { 'aria-label': name, class: question.length > LONG_TOPIC && 'long' },
      face(resident),
      h('h2', {}, h('b', {}, name), h('small', {}, residentLife(resident))),
      later,
      h('p', { class: 'tw-q', lang: 'en' }, question),
      h('p', { class: 'tw-ja', lang: 'ja' }, ja),
      build,
      message,
    )
    const stand = h(
      'button',
      {
        type: 'button',
        title: name,
        'aria-label': `${name} · ${question}`,
        onclick: () => build.focus(),
      },
      person(resident),
    )
    const mark = (on: boolean) => {
      for (const el of [card, stand]) el.classList.toggle('on', on)
    }
    for (const el of [card, stand]) {
      el.addEventListener('mouseenter', () => mark(true))
      el.addEventListener('mouseleave', () => mark(false))
      el.addEventListener('focusin', () => mark(true))
      el.addEventListener('focusout', () => mark(false))
    }
    return { card, stand }
  }

  function draw(state: TownState): void {
    const { waiting, streets, completed } = streetsOf(state.houses, seated)
    seated = waiting.map((house) => house.id)
    replace(
      stats,
      icon('cottage'),
      m.completed,
      ' ',
      m.stats(completed, wordsWritten(state.houses)),
    )
    const drawStreet = () => {
      page = Math.min(page, Math.max(0, streets.length - 1))
      const houses = streets[page] ?? []
      replace(street, ...houses.map(lot))
      if (page === 0 && houses.length < LOTS_PER_STREET) {
        street.append(
          h(
            'button',
            { class: 'tw-vacant', type: 'button', onclick: () => own.showModal(), title: m.own },
            '+ ',
            m.nextHouse,
          ),
        )
      }
      if (streets.length > 1) {
        const arrow = (step: number, title: string) =>
          h(
            'button',
            {
              type: 'button',
              title,
              'aria-label': title,
              disabled: !streets[page + step],
              onclick: () => {
                page += step
                drawStreet()
              },
            },
            step === 1 ? '›' : '‹',
          )
        replace(
          nav,
          arrow(-1, m.previousStreet),
          `${m.street} ${page + 1} / ${streets.length}`,
          arrow(1, m.nextStreet),
        )
      } else replace(nav)
    }
    drawStreet()
    const guests = waiting.map(visitor)
    replace(plaza, ...guests.map(({ stand }) => stand))
    replace(visitors, ...guests.map(({ card }) => card))
    if (waiting.length === WAITING_SHOWN) return
    if (state.aiConfigured) visitors.append(note(working(m.waiting)))
    else if (waiting.length === 0) visitors.append(note(m.noAi))
  }

  async function load(): Promise<void> {
    const current = ++request
    const state = await readTown()
    if (!alive || current !== request) return
    draw(state)
    if (!state.aiConfigured || !needsHouseTopics(state.houses)) return
    // 「また今度」で入れ替えた後に古い補充結果で上書きしない。
    const refill = state.houses.filter(isWaiting).length < WAITING_SHOWN
    try {
      const stocked = await stockTown()
      if (alive && current === request && refill) draw(stocked)
    } catch (e) {
      if (!alive || current !== request || !refill) return
      const retry = h('button', { class: 'tw-go', type: 'button' }, m.retry)
      retry.addEventListener('click', () => start())
      visitors.querySelector('.tw-note')?.remove()
      visitors.append(note(m.waitingFailed(errorText(e)), ' ', retry))
    }
  }

  function ownForm(): HTMLDialogElement {
    const dialog = h('dialog', { 'aria-label': m.own, class: 'tw-modal' })
    const topic = h('input', {
      type: 'text',
      maxlength: MAX_TOPIC,
      placeholder: m.ownPlaceholder,
      'aria-label': m.own,
    })
    const reader = h(
      'select',
      { 'aria-label': m.ownReader },
      ...RESIDENTS.map((r) => h('option', { value: r }, `${residentName(r)} — ${residentLife(r)}`)),
    )
    const message = h('p', { class: 'error' })
    const send = h('button', { class: 'tw-go', type: 'submit', disabled: true }, m.ownStart)
    topic.addEventListener('input', () => {
      send.disabled = topic.value.trim() === ''
    })
    const form = h(
      'form',
      { class: 'tw-own' },
      h('h2', {}, m.own),
      topic,
      h('label', {}, m.ownReader, ' ', reader),
      h(
        'div',
        { class: 'tw-foot' },
        h('button', { type: 'button', class: 'tw-link', onclick: () => dialog.close() }, m.cancel),
        send,
      ),
      message,
    )
    form.addEventListener('submit', async (event) => {
      event.preventDefault()
      const resident = reader.value
      if (send.disabled || !isResident(resident)) return
      send.disabled = true
      try {
        const house = await addOwnHouse(topic.value, resident)
        if (alive) location.hash = routeHash({ name: 'house', id: house.id })
      } catch (e) {
        send.disabled = false
        replace(message, m.failed(errorText(e)))
      }
    })
    dialog.append(form)
    return dialog
  }

  function start(): void {
    load().catch((e: unknown) => {
      if (alive) replace(visitors, errorBox(e))
    })
  }
  start()
  return {
    ...STATIC_VIEW,
    dispose() {
      alive = false
    },
  }
}
