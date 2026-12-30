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
  let selected = 0
  const street = h('div', { class: 'tw-street' })
  const nav = h('nav', { class: 'tw-streets', 'aria-label': m.street })
  const stats = h('span')
  const plaza = h('div', { class: 'tw-plaza' })
  const visitors = h(
    'div',
    { class: 'tw-visitors', 'aria-live': 'polite' },
    h('p', { class: 'tw-note' }, t().loading),
  )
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

  function visitor(house: House): HTMLElement {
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
    return h(
      'article',
      {},
      face(resident),
      h(
        'div',
        {},
        h('h2', {}, residentName(resident), h('small', {}, residentLife(resident))),
        h('p', { class: 'tw-q', lang: 'en' }, question),
        h('p', { class: 'tw-ja', lang: 'ja' }, ja),
        h(
          'div',
          { class: 'tw-actions' },
          h(
            'a',
            { class: 'tw-go', href: routeHash({ name: 'house', id: house.id }) },
            icon('cottage'),
            m.build,
          ),
          later,
        ),
        message,
      ),
    )
  }

  function draw(state: TownState): void {
    const { waiting, streets, completed } = streetsOf(state.houses)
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
    const choose = (i: number) => {
      const house = waiting[i]
      if (!house) return
      selected = i
      Array.from(plaza.children).forEach((el, j) => {
        el.setAttribute('aria-pressed', String(i === j))
      })
      replace(visitors, visitor(house))
    }
    replace(
      plaza,
      ...waiting.map(({ topic }, i) =>
        h(
          'button',
          {
            type: 'button',
            title: residentName(topic.resident),
            'aria-label': `${residentName(topic.resident)} · ${topic.question}`,
            onclick: () => choose(i),
          },
          person(topic.resident),
        ),
      ),
    )
    if (waiting.length) choose(Math.min(selected, waiting.length - 1))
    else
      replace(
        visitors,
        h('p', { class: 'tw-note' }, state.aiConfigured ? working(m.waiting) : m.noAi),
      )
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
      if (!alive || current !== request || state.houses.some(isWaiting)) return
      const retry = h('button', { class: 'tw-go', type: 'button' }, m.retry)
      retry.addEventListener('click', () => start())
      replace(visitors, h('p', { class: 'tw-note' }, m.waitingFailed(errorText(e)), ' ', retry))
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
