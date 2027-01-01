import { type HousePart, type HouseState, nextFinishing } from '../../shared/house.js'
import { roomsOf } from '../../shared/town-layout.js'
import { h } from '../dom.js'
import { t } from '../i18n.js'
import { placeName, placeTerm, termTag } from './house-parts.js'
import { furniture, plot } from './town-art.js'

interface Drawing {
  fresh: number | null
  target: number | null
  /** 選んでいる部屋（0 から）。 */
  picked: number | null
  finishing: boolean
}

/** 断面の各部品と設計図は、同じ記録番号で結ぶ。 */
export function building(state: HouseState, { fresh, target, picked, finishing }: Drawing) {
  const m = t().town
  const part = (p: HousePart, kind: string, child?: Node | string) => {
    const el = h('span', { class: `tw-piece ${kind}`, 'data-part': p.id, title: p.text }, child)
    if (p.id === fresh) el.classList.add('drop')
    if (p.id === target) el.classList.add('target')
    return el
  }
  const one = state.size === 'one'
  const rooms = roomsOf(state)
  const site = h('div', { class: 'tw-site', role: 'group', 'aria-label': m.scene })
  const shell = state.parts.find((p) => p.card === 'room')
  const opinion = state.parts.find((p) => p.card === 'opinion')
  if (!shell && !rooms[0]?.reason) {
    site.append(plot(null))
    if (!opinion) site.append(h('span', { class: 'tw-ghost' }, m.sign))
  } else {
    site.classList.add(rooms.length === 3 ? 'triple' : 'pair')
    const row = h('div', { class: one ? 'tw-rooms corners' : 'tw-rooms' })
    rooms.forEach(({ reason, items, light }, i) => {
      const label = [`${placeName(state, i)} `, termTag(placeTerm(state, i))]
      const color = one ? 'tw-rs' : 'tw-ts'
      const room = h('div', { class: i === picked ? 'tw-zone picked' : 'tw-zone' })
      if (!reason) room.append(h('b', { class: `tw-space ${color}` }, h('span', {}, ...label)))
      else {
        const floor = h('div', { class: 'tw-floor' })
        if (light) room.append(part(light, 'tw-lamp'))
        for (const item of items) floor.append(part(item, 'tw-object', furniture(item.item)))
        if (target === reason.id || items.some((item) => item.id === target)) {
          floor.append(h('span', { class: 'tw-place' }, m.here))
        }
        room.append(
          floor,
          part(reason, `tw-tag ${color}`, h('span', {}, ...label, ` ${reason.text}`)),
        )
      }
      row.append(room)
    })
    site.append(row)
  }
  if (opinion) site.append(part(opinion, 'tw-sign', opinion.text))
  if (shell) site.append(part(shell, 'tw-summary', shell.text))
  for (const p of state.parts) {
    if (
      p.card === 'but' ||
      p.card === 'answer' ||
      p.card === 'hook' ||
      p.card === 'thesis' ||
      p.card === 'conclusion'
    ) {
      site.append(part(p, `tw-part-${p.card}`))
    }
  }
  if (finishing) {
    const next = nextFinishing(state)
    if (next)
      site.append(
        h(
          'span',
          { class: 'tw-marker' },
          next === 'thesis' ? m.door : next === 'conclusion' ? m.roof : m.parts.hook,
        ),
      )
  }
  return site
}
