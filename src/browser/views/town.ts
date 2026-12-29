import { outsideOf, type TownHouse, townScene } from '../../shared/diorama.js'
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
import { addOwnHouse, readTown, skipHouse, stockTown, type TownState } from '../api.js'
import { h, replace } from '../dom.js'
import { t } from '../i18n.js'
import { svgNode } from '../svg.js'
import { errorBox, errorText, header, working } from '../ui.js'
import { STATIC_VIEW, type View } from '../view.js'
import { face, residentLife, residentName, sceneWords } from './house-parts.js'

/** エッセイの街（`docs/plans/archive/essay-town.md`）: 建てた家と、お題を持って待っている住人。 */

const WAITING_SHOWN = 3
const MAX_TOPIC = 300

function toTownHouse(house: House): TownHouse {
  return {
    id: house.id,
    label: `${residentName(house.topic.resident)}: ${house.topic.question}`,
    done: house.finishedAt !== null,
    ...outsideOf(readHouse(house.records), house.topic.resident),
  }
}

function scene(houses: readonly House[]): HTMLElement {
  const m = t().town
  const started = houses.filter((house) => !isWaiting(house))
  const done = started.filter((house) => house.finishedAt !== null)
  const { body, width, height } = townScene(started.map(toTownHouse), sceneWords())
  return h(
    'div',
    { class: 'tw-town' },
    svgNode(width, height, body, m.title),
    h(
      'div',
      { class: 'tw-title' },
      h('h1', {}, m.title),
      h('p', {}, started.length === 0 ? m.empty : m.stats(done.length, wordsWritten(houses))),
    ),
  )
}

export function renderTown(app: HTMLElement): View {
  const m = t().town
  let alive = true
  const map = h('div', {}, h('p', { class: 'boot' }, t().loading))
  const visitors = h('div', { class: 'tw-visitors' })
  replace(
    app,
    header([h('span', { class: 'crumb' }, '／ ', h('b', {}, t().header.town))]),
    h('main', { class: 'tw' }, map, h('div', { class: 'tw-desk' }, visitors, ownForm())),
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
          h('a', { class: 'tw-go', href: routeHash({ name: 'house', id: house.id }) }, m.build),
          later,
        ),
        message,
      ),
    )
  }

  function draw(state: TownState): void {
    replace(map, scene(state.houses))
    const waiting = state.houses.filter(isWaiting).slice(0, WAITING_SHOWN)
    replace(visitors, ...waiting.map(visitor))
    if (waiting.length === 0) {
      visitors.append(
        h('p', { class: 'tw-note' }, state.aiConfigured ? working(m.waiting) : m.noAi),
      )
    }
  }

  async function load(): Promise<void> {
    const state = await readTown()
    if (!alive) return
    draw(state)
    if (!state.aiConfigured || !needsHouseTopics(state.houses)) return
    // 次の住人で待たないように作っておく。だれもいないときだけ、できるのを待って描き直す
    try {
      const stocked = await stockTown()
      if (alive && state.houses.filter(isWaiting).length < WAITING_SHOWN) draw(stocked)
    } catch (e) {
      if (!alive || state.houses.some(isWaiting)) return
      const retry = h('button', { class: 'tw-go', type: 'button' }, m.retry)
      retry.addEventListener('click', () => start())
      replace(visitors, h('p', { class: 'tw-note' }, m.waitingFailed(errorText(e)), ' ', retry))
    }
  }

  function ownForm(): HTMLElement {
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
      h('b', {}, m.own),
      topic,
      h('label', {}, m.ownReader, ' ', reader),
      send,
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
    return form
  }

  function start(): void {
    load().catch((e: unknown) => {
      if (alive) replace(map, errorBox(e))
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
