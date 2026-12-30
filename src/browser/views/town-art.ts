import { outsideOf } from '../../shared/diorama.js'
import {
  HOUSE_ITEMS,
  type HouseItem,
  type HouseSize,
  type HouseState,
  RESIDENTS,
  type Resident,
} from '../../shared/house.js'
import { h } from '../dom.js'
import { svgNode } from '../svg.js'

// アトラスの端に隣の絵が入らないよう、各コマの中心と幅を原画のピクセルで指定する。
function sprite(name: string, width: number, height: number, x: number, y: number, side: number) {
  const el = h('span', { class: `tw-sprite tw-${name}`, 'aria-hidden': true })
  el.style.backgroundSize = `${(width * 100) / side}% ${(height * 100) / side}%`
  el.style.backgroundPosition = `${((x - side / 2) * 100) / (width - side)}% ${((y - side / 2) * 100) / (height - side)}%`
  return el
}

export function person(resident: Resident) {
  const index = RESIDENTS.indexOf(resident)
  return sprite('person', 1774, 887, 222 + 443 * (index % 4), index < 4 ? 221 : 665, 442)
}

export function furniture(item: HouseItem) {
  const i = HOUSE_ITEMS.indexOf(item)
  const row = Math.floor(i / 6)
  if (item === 'bicycle') {
    const bike = sprite('item', 1536, 1024, 402, 640, 260)
    bike.style.clipPath = 'inset(5% 0)'
    return bike
  }
  if (item === 'sofa') return sprite('item', 1536, 1024, 151, 398, 262)
  const x = [147, 405, 649, 887, 1134, 1390][i % 6] ?? 0
  const y = [143, 398, 640, 891][row] ?? 0
  const side = row === 2 ? 232 : 256
  return sprite('item', 1536, 1024, x, y, side)
}

// 各住宅の窓の中心。左の窓から順に、対応する理由の「だから何？」で点灯する。
const homes = {
  one: [
    [240, 256, 480, [[43, 64]]],
    [240, 760, 480, [[35, 62]]],
  ],
  two: [
    [
      726,
      256,
      480,
      [
        [33, 62],
        [84, 61],
      ],
    ],
    [
      1255,
      760,
      536,
      [
        [32, 61],
        [79, 61],
      ],
    ],
  ],
  three: [
    [
      1255,
      256,
      536,
      [
        [26, 67],
        [54, 40],
        [81, 67],
      ],
    ],
  ],
} as const

export function home(state: HouseState | null, id: number) {
  if (!state) return sprite('home', 1536, 1024, 726, 760, 480)
  const { size, lights } = outsideOf(state, null)
  const variants = homes[size]
  const [x, y, side, windows] = variants[id % variants.length] ?? variants[0]
  const el = sprite('home', 1536, 1024, x, y, side)
  windows.forEach(([left, top], i) => {
    const pane = h('span', { class: lights[i] ? 'tw-window lit' : 'tw-window' })
    pane.style.left = `${left}%`
    pane.style.top = `${top}%`
    el.append(pane)
  })
  return el
}

export const plot = (size: HouseSize | null) =>
  h('span', { class: `tw-plot ${size ?? 'empty'}`, 'aria-hidden': true })

const icons = {
  book: '<path fill="#fff8df" stroke="#286758" stroke-width="1.8" stroke-linejoin="round" d="M12 5Q8 2 2 2v15q6 0 10 3 4-3 10-3V2q-6 0-10 3v15"/><path fill="#c8613b" d="M16 3l3-.6v9l-1.5-1-1.5 2z"/>',
  pencil:
    '<path d="M3 21l2-7L17 2q1-1 3 1l1 1q2 2 1 3L10 19z" fill="#ef9e3c" stroke="#a04d24" stroke-width="1.5"/><path fill="#fff8df" d="M4 20l1.6-5 3.5 3.5zM14 6l2-2 4.6 4.6-2 2z"/>',
  cottage:
    '<rect x="4" y="9" width="16" height="13" rx="3" fill="#ffdf9e"/><path d="M9 22v-5a3 3 0 0 1 6 0v5" fill="#955839"/><path d="M3 11 12 3l9 8" fill="none" stroke="#e86a44" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="10" r="1.7" fill="#558979"/>',
}
export const icon = (name: keyof typeof icons) => svgNode(24, 24, icons[name])
