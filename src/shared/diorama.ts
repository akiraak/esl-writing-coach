import {
  circle,
  dark,
  escapeText,
  group,
  Iso,
  itemArt,
  light,
  line,
  oval,
  path,
  rect,
  residentArt,
  text,
} from './diorama-parts.js'
import {
  contentsOf,
  type HouseSize,
  type HouseState,
  isLit,
  type Resident,
  reasonsOf,
  SIZE_RULE,
} from './house.js'

/**
 * 街の絵（`docs/plans/archive/essay-town.md` の「デザイン」）: 建てている家の断面・外から見た家・街。SVG の文字列を返す純関数。
 * 部品は `diorama-parts.ts`。書いた文と絵をつなぐため、家の部分には `data-part`（部分の id）を付ける。
 */

const INK = '#26323a'
const PAPER = '#fffdf5'
const GRASS = '#8fce7f'
const LAWN = '#b4e2a2'
const PATH = '#f0e2c4'
const RED = '#c9452d'

/** 部屋の色（壁・奥の壁・床・敷物）。屋根の色は大きさごと。 */
const ROOMS = [
  ['#ffe3a6', '#f3c777', '#c98a55', '#e0583f'],
  ['#cfe6f2', '#a9cfe2', '#b98a63', '#3a6ea8'],
  ['#dcecc8', '#bcd8a2', '#c08c5a', '#4b9a72'],
] as const
const HOUSE_COLORS = [
  ['#fff0d6', '#e0583f'],
  ['#ffd977', '#3a6ea8'],
  ['#f8c9bd', '#7a5bb0'],
  ['#dcecc8', '#4b9a72'],
  ['#cfe6f2', '#c9852d'],
] as const
const SIZE_COLORS: Readonly<Record<HouseSize, readonly [string, string]>> = {
  one: ['#ffe3a6', '#e0583f'],
  two: ['#cfe6f2', '#3a6ea8'],
  three: ['#dcecc8', '#4b9a72'],
}

/** 絵の中の文字（言語ごと。英語の文は書いたものをそのまま出す）。 */
export interface SceneWords {
  room(n: number): string
  corner(n: number): string
  /** 次に置く所。 */
  here: string
  sign: string
  roof: string
  door: string
  nextHouse: string
}

/** 目で見た文字の幅（日本語は 2 つ分）。 */
const widthOf = (value: string) => [...value].reduce((w, c) => w + (c > '\u2e80' ? 1.9 : 1), 0)

function shorten(value: string, max: number): string {
  if (widthOf(value) <= max) return value
  let out = ''
  for (const c of value) {
    if (widthOf(out + c) > max - 1) break
    out += c
  }
  return `${out.trimEnd()}…`
}

/** 札（中央上が x, y）。 */
function tag(x: number, y: number, value: string, color: string): string {
  const label = shorten(value, 32)
  const w = widthOf(label) * 7.6 + 22
  return (
    rect(x - w / 2, y, w, 26, '#fffdf8', 5, `stroke="${color}" stroke-width="2"`) +
    text(x, y + 18, label, '#2a2620', 14)
  )
}

/** 家の部分。`fresh` ならできたばかり（上から落ちる）。 */
function part(id: number, body: string, fresh: number | null, name = 'drop'): string {
  return group(body, `class="part${id === fresh ? ` ${name}` : ''}" data-part="${id}"`)
}

/** 看板の文を 2 行に分ける。 */
function signLines(value: string): [string, string] {
  const words = value.split(' ')
  let first = ''
  while (words.length > 0 && widthOf(`${first} ${words[0]}`) <= 18) {
    first = `${first} ${words.shift()}`.trim()
  }
  return first === '' ? [shorten(value, 17), ''] : [first, shorten(words.join(' '), 17)]
}

function signArt(s: Iso, value: string): string {
  const [x, y] = s.at(0.6, 10.7)
  const [a, b] = signLines(value)
  return (
    rect(x - 4, y - 70, 8, 70, '#8a5a34') +
    rect(x - 74, y - 122, 148, 56, '#c98a4a', 5) +
    rect(x - 68, y - 116, 136, 44, PAPER, 3) +
    text(x, y - (b === '' ? 89 : 98), a, INK, 14) +
    (b === '' ? '' : text(x, y - 80, b, INK, 14))
  )
}

function signGhost(s: Iso, words: SceneWords): string {
  const [x, y] = s.at(0.6, 10.7)
  const dash = `stroke-dasharray="9 7"`
  return (
    rect(
      x - 74,
      y - 120,
      148,
      58,
      'rgba(255,253,245,.55)',
      6,
      `stroke="${PAPER}" stroke-width="3" ${dash}`,
    ) +
    line(`M${x} ${y - 62}V${y}`, PAPER, 3, dash) +
    text(x, y - 86, words.sign, INK, 15)
  )
}

function ground(s: Iso, height: number, w: number): string {
  return (
    rect(0, 0, 1160, height, GRASS) +
    oval(716, height - 14, 150, 40, '#e9dcb4') +
    oval(716, height - 12, 136, 33, '#58b7b0') +
    s.tree(-9, -3) +
    s.tree(-6.4, 3.4, 1.2) +
    s.tree(w + 4, 0.6, 1.2) +
    s.tree(w + 2, -6, 1) +
    s.floor(-1, -1, w + 2, 8.4, LAWN)
  )
}

function lamp(s: Iso, x: number, y: number, on: boolean): string {
  return s.stand(
    x,
    y,
    0,
    oval(0, 0, 11, 5, '#4a4452') +
      line('M0 0V-74', '#4a4452', 4) +
      (on ? circle(0, -78, 46, '#fff1a8', 'class="glow" opacity=".5"') : '') +
      path('M-19-68L-10-96H10L19-68z', on ? '#ffd34f' : '#b8bcc4'),
  )
}

/** 次に置く所（点線の箱）。 */
function ghostBox(s: Iso, x: number, y: number, words: SceneWords): string {
  const dash = 'stroke-dasharray="7 6"'
  const corners = [
    [x - 0.8, y - 0.8],
    [x + 0.8, y - 0.8],
    [x + 0.8, y + 0.8],
    [x - 0.8, y + 0.8],
  ] as const
  const [a, b] = s.at(x, y, 1.9)
  const w = widthOf(words.here) * 8 + 16
  return (
    s.floor(x - 0.8, y - 0.8, 1.6, 1.6, PAPER, 0, 'opacity=".55"') +
    line(s.outline(corners), RED, 3, dash) +
    line(s.outline(corners.map(([p, q]) => [p, q, 1.6] as const)), RED, 3, dash) +
    rect(a - w / 2, b - 34, w, 26, PAPER, 6, `stroke="${RED}" stroke-width="2.5"`) +
    text(a, b - 15, words.here, '#a5321c', 15)
  )
}

/** まだ建っていない部屋（地面の点線）。 */
function emptyLot(s: Iso, x: number, w: number, label: string): string {
  const [a, b] = s.at(x + w / 2, 2.8)
  const corners = [
    [x, 0],
    [x + w, 0],
    [x + w, 5.6],
    [x, 5.6],
  ] as const
  return (
    line(s.outline(corners), PAPER, 4, 'stroke-dasharray="11 9"') + text(a, b + 5, label, INK, 16)
  )
}

/** 塀（反対の声）と門（返事）。返事を書くまでは閉じている。 */
function fenceArt(s: Iso, y: number, from: number, to: number, gate: number | null): string {
  const open = (x: number) => gate !== null && x > gate - 0.15 && x < gate + 1.75
  let out = ''
  for (let x = from; x <= to; x += 0.7) if (!open(x)) out += s.box(x, y, 0, 0.16, 0.16, 0.95, PAPER)
  if (gate === null) return out + s.box(from, y + 0.05, 0.5, to - from, 0.08, 0.16, PAPER)
  return (
    out +
    s.box(from, y + 0.05, 0.5, gate - from, 0.08, 0.16, PAPER) +
    s.box(gate + 1.7, y + 0.05, 0.5, to - gate - 1.7, 0.08, 0.16, PAPER)
  )
}

function gateArt(s: Iso, y: number, x: number): string {
  return (
    s.box(x - 0.1, y - 0.05, 0, 0.24, 0.24, 1.5, '#4b9a72') +
    s.box(x + 1.55, y - 0.05, 0, 0.24, 0.24, 1.5, '#4b9a72') +
    s.box(x - 0.05, y + 0.2, 0.2, 0.1, 0.9, 0.8, '#6fb58d') +
    s.box(x + 1.65, y + 0.2, 0.2, 0.1, 0.9, 0.8, '#6fb58d')
  )
}

export interface BuildOptions {
  /** 選んでいるカードの、続きになる部分。 */
  target: number | null
  /** できたばかりの部分（動かす）。 */
  fresh: number | null
  /** 仕上げの途中か（道とドアの場所を点線で示す）。 */
  finishing: boolean
  words: SceneWords
}

export const BUILD_SCENE = { width: 1160, height: 470 } as const

/** 建てている家（手前の壁を外した断面）。 */
export function buildScene(state: HouseState, options: BuildOptions): string {
  const { target, fresh, finishing, words } = options
  const size = state.size ?? 'two'
  const reasons = reasonsOf(state)
  const byCard = (card: string) => state.parts.find((p) => p.card === card)
  const oneRoom = size === 'one'
  const room = byCard('room')
  const count = oneRoom ? Math.max(SIZE_RULE.one.min, reasons.length) : SIZE_RULE[size].max
  const w = count < 3 ? 6.8 : 5
  const total = w * count + 0.2 * (count + 1)
  const s = count < 3 ? new Iso(316, 164, 25) : new Iso(340, 164, 24.5)
  let out = ground(s, BUILD_SCENE.height, total)

  // 選んだカードの答えが入る部屋
  const selected = reasons.find(
    (r) => r.id === target || contentsOf(state, r.id).some((p) => p.id === target),
  )
  for (let i = 0; i < count; i++) {
    const x = 0.2 + i * (w + 0.2)
    const reason = reasons[i]
    const built = oneRoom ? room !== undefined : reason !== undefined
    if (!built) {
      out += emptyLot(s, x, w, oneRoom ? words.corner(i + 1) : words.room(i + 1))
      continue
    }
    const [wallY, wallX, floor] = ROOMS[oneRoom ? 0 : i] ?? ROOMS[0]
    const wide = w + (oneRoom && i < count - 1 ? 0.2 : 0)
    const planks = [1.1, 2.2, 3.3, 4.4].map((q) => s.floor(x, q, wide, 0.06, dark(floor, 0.16)))
    const shell =
      s.floor(x, 0, wide, 5.6, floor) +
      planks.join('') +
      s.faceY(x, 0, 0, wide, 3.9, wallY) +
      s.faceY(x, 0, 0, wide, 0.35, PAPER) +
      (i === 0
        ? s.box(0, -0.2, 0, 0.2, 5.8, 0.12, PAPER) +
          s.faceX(x, 0, 0, 5.6, 3.9, wallX) +
          s.faceX(x, 0, 0, 5.6, 0.35, PAPER)
        : oneRoom
          ? line(
              `M${s.p(x - 0.1, 0.2, 0.02)}L${s.p(x - 0.1, 5.5, 0.02)}`,
              PAPER,
              4,
              'stroke-dasharray="10 8"',
            )
          : s.box(x - 0.2, 0, 0, 0.2, 5.6, 0.5, PAPER))
    const owner = oneRoom ? room : reason
    out += part(owner?.id ?? -1, shell, fresh, 'appear')
    if (reason === undefined) {
      const [a, b] = s.at(x + w / 2, 2.8)
      out += text(a, b + 5, words.corner(i + 1), PAPER, 16)
      continue
    }
    const rug = (ROOMS[i] ?? ROOMS[0])[3]
    out += part(
      reason.id,
      s.floor(x + 0.5, 0.9, w - 1, 4.1, rug, 0.02) +
        s.floor(x + 0.75, 1.15, w - 1.5, 3.6, light(rug, 0.28), 0.02),
      fresh,
      'appear',
    )
    const spots = [
      [x + w * 0.27, 1.9],
      [x + w * 0.76, 1.9],
      [x + w * 0.27, 4],
      [x + w * 0.76, 4],
    ] as const
    const contents = contentsOf(state, reason.id).sort((a, b) => a.id - b.id)
    const lampPart = contents.find((p) => p.card === 'so')
    const lampArt = lamp(s, x + w * 0.52, 0.55, lampPart !== undefined)
    const things: [number, string][] = [
      [x + w * 0.52 + 0.55, group(lampArt, `class="${lampPart?.id === fresh ? 'lit' : ''}"`)],
    ]
    for (const [j, p] of contents.entries()) {
      const spot = spots[j]
      if (spot === undefined) break
      const [px, py] = spot
      const halo =
        p.id === fresh || p.id === target
          ? s.disc(px, py, 0.03, 1.05, '#ffd34f', 'opacity=".85"')
          : ''
      things.push([px + py, halo + part(p.id, itemArt(s, p.item, px, py), fresh)])
    }
    const next = spots[contents.length]
    if (selected === reason && next !== undefined) {
      things.push([next[0] + next[1], ghostBox(s, next[0], next[1], words)])
    }
    out += things
      .sort(([a], [b]) => a - b)
      .map(([, art]) => art)
      .join('')
  }

  const complete = oneRoom ? room !== undefined : reasons.length === count
  if (complete) {
    const roof =
      `M${s.p(-0.2, 5.8, 4.1)}L${s.p(-0.2, 2.8, 6.4)}L${s.p(total, 2.8, 6.4)}L${s.p(total, -0.2, 4.1)}` +
      `M${s.p(-0.2, 2.8, 6.4)}L${s.p(-0.2, -0.2, 4.1)}`
    const [a, b] = s.at(total * 0.55, 2.8, 6.4)
    out +=
      s.box(0, -0.2, 3.9, total, 0.2, 0.22, PAPER) +
      s.floor(0, 0, 0.2, 5.6, PAPER, 3.9) +
      line(roof, PAPER, 4, 'stroke-dasharray="11 9"') +
      text(a + 66, b - 14, words.roof, INK, 15)
  }
  const doorX = total / 2 - 0.8
  out += frontArt(s, state, doorX, options)
  const but = byCard('but')
  const answer = byCard('answer')
  if (but !== undefined) {
    const gate = answer === undefined ? null : doorX
    out += part(but.id, fenceArt(s, 9, 3.2, total + 0.4, gate), fresh)
    if (answer !== undefined) out += part(answer.id, gateArt(s, 9, doorX), fresh)
  }
  for (const [i, reason] of reasons.entries()) {
    const shift = finishing ? (i === 0 ? -1 : 1.4) : 0
    const [a, b] = s.at(0.2 + i * (w + 0.2) + w / 2 + shift, 5.9)
    out += part(
      reason.id,
      tag(
        a - 10,
        b + 4,
        shorten(reason.text, count < 3 ? 32 : 22),
        oneRoom ? '#4b9a72' : '#3a6ea8',
      ),
      fresh,
      'appear',
    )
  }
  if (room !== undefined) {
    const [a, b] = s.at(total / 2, 8.6)
    out += part(room.id, tag(a - 70, b + 50, room.text, '#3a6ea8'), fresh, 'appear')
  }
  const opinion = byCard('opinion')
  return (
    out +
    (opinion === undefined
      ? signGhost(s, words)
      : part(opinion.id, signArt(s, opinion.text), fresh))
  )
}

/** 玄関の道（書き出し）とドア（主張）。 */
function frontArt(s: Iso, state: HouseState, x: number, options: BuildOptions): string {
  const { fresh, finishing, words } = options
  const hook = state.parts.find((p) => p.card === 'hook')
  const thesis = state.parts.find((p) => p.card === 'thesis')
  let out = ''
  if (hook !== undefined) {
    const stones = [6, 7, 8, 9, 10].map((q) => s.floor(x + 0.2, q, 1.2, 0.7, '#d9c69c', 0.03))
    out += part(hook.id, s.floor(x, 5.6, 1.6, 5.4, PATH, 0.02) + stones.join(''), fresh, 'appear')
  } else if (finishing) {
    const corners = [
      [x, 5.6],
      [x + 1.6, 5.6],
      [x + 1.6, 11],
      [x, 11],
    ] as const
    out += line(s.outline(corners), RED, 4, 'stroke-dasharray="8 6"')
  }
  if (thesis !== undefined) {
    out += part(
      thesis.id,
      s.box(x - 0.1, 5.5, 0, 1.8, 0.16, 2.7, PAPER) +
        s.faceY(x + 0.1, 5.67, 0, 1.4, 2.45, '#7a4a30') +
        s.onY(
          x + 0.1,
          5.67,
          2.45,
          rect(0.25, 0.3, 0.9, 0.7, '#ffd34f', 0.05) + circle(1.18, 1.4, 0.08, '#ffd34f'),
        ),
      fresh,
    )
  } else if (finishing) {
    const frame = `M${s.p(x, 5.6)}L${s.p(x, 5.6, 2.6)}L${s.p(x + 1.6, 5.6, 2.6)}L${s.p(x + 1.6, 5.6)}`
    const [a, b] = s.at(x + 0.8, 5.6, 2.6)
    const w = widthOf(words.door) * 7.6 + 18
    out +=
      line(frame, RED, 4, 'stroke-dasharray="8 6"') +
      rect(a - w / 2, b - 44, w, 28, PAPER, 6, `stroke="${RED}" stroke-width="2.5"`) +
      text(a, b - 24, words.door, '#a5321c', 14)
  }
  return out
}

export interface OutsideView {
  size: HouseSize
  /** 部屋（ワンルームでは 1 つ）ごとに、明かりがついているか。 */
  lights: readonly boolean[]
  fence: boolean
  resident: Resident | null
}

/** 家の見た目（部屋の数・明かり・塀）。 */
export function outsideOf(state: HouseState, resident: Resident | null): OutsideView {
  const size = state.size ?? 'two'
  const lit = reasonsOf(state).map((r) => isLit(state, r.id))
  return {
    size,
    lights: size === 'one' ? [lit.includes(true)] : lit,
    fence: state.parts.some((p) => p.card === 'but'),
    resident,
  }
}

const OUTSIDE: Readonly<Record<HouseSize, [number, number, number]>> = {
  one: [252, 200, 27],
  two: [232, 176, 25],
  three: [212, 190, 21],
}

/** 屋根がのった家（560 × 560）。`small` は大きさを選ぶ画面の小さい絵（360 × 250）。 */
export function outsideScene(view: OutsideView, small = false): string {
  const { size, lights, fence, resident } = view
  const rooms = size === 'one' ? 1 : SIZE_RULE[size].max
  const s = small
    ? { one: new Iso(170, 120, 15), two: new Iso(160, 122, 13.5), three: new Iso(140, 112, 11.5) }[
        size
      ]
    : new Iso(...OUTSIDE[size])
  const [wall, roof] = SIZE_COLORS[size]
  const w = rooms > 1 ? 3.4 * rooms + 2.4 : 7.4
  const d = 5
  const h = 3.5
  const o = 0.45
  const doorX = w - 1.9
  const lit = lights.includes(true)
  let out =
    rect(0, 0, small ? 360 : 560, small ? 250 : 560, GRASS) +
    s.floor(-1.2, -1, w + 2.6, d + 5, LAWN) +
    s.tree(-1, -2, 0.9) +
    s.tree(w + 0.6, -1.6, 1) +
    s.poly(
      [
        [w, 0.4],
        [w + 1.3, 1.2],
        [w + 1.3, d + 0.7],
        [1, d + 1.1],
        [0, d],
      ],
      'rgba(20,40,40,.16)',
    ) +
    s.floor(doorX, d, 1.3, 4, PATH, 0.01) +
    s.box(0, 0, 0, w, d, h, wall) +
    s.poly(
      [
        [w, 0, h],
        [w, d, h],
        [w, d / 2, h + 2.3],
      ],
      dark(wall, 0.26),
    ) +
    s.poly(
      [
        [-o, -o, h - 0.2],
        [w + o, -o, h - 0.2],
        [w + o, d / 2, h + 2.35],
        [-o, d / 2, h + 2.35],
      ],
      dark(roof, 0.24),
    ) +
    s.box(w * 0.3, 1.1, h + 1.4, 0.7, 0.6, 1.7, '#a9643f') +
    s.poly(
      [
        [-o, d + o, h - 0.3],
        [w + o, d + o, h - 0.3],
        [w + o, d / 2, h + 2.35],
        [-o, d / 2, h + 2.35],
      ],
      roof,
    ) +
    s.faceY(-o, d + o, h - 0.55, w + 2 * o, 0.25, dark(roof, 0.2))
  const wide = rooms > 1 ? 2 : 3.6
  for (let i = 0; i < rooms; i++) {
    const x = rooms > 1 ? 0.7 + i * 3.4 : 0.8
    out +=
      s.faceY(x, d, 1, wide, 1.6, PAPER) +
      s.faceY(x + 0.15, d, 1.15, wide - 0.3, 1.3, lights[i] ? '#ffd34f' : '#7fb3c4') +
      s.onY(
        x,
        d,
        2.6,
        line(`M${wide / 2} .1V1.5${rooms > 1 ? '' : 'M.95.1V1.5M2.65.1V1.5'}`, PAPER, 0.12),
      )
  }
  out +=
    s.faceY(doorX, d, 0, 1.3, 2.4, '#7a4a30') +
    s.onY(
      doorX,
      d,
      2.4,
      rect(0.25, 0.3, 0.8, 0.7, lit ? '#ffd34f' : '#7fb3c4', 0.05) +
        circle(1.08, 1.4, 0.08, '#ffd34f'),
    ) +
    s.faceX(w, 1.6, 1.1, 1.7, 1.4, PAPER) +
    s.faceX(w, 1.75, 1.25, 1.4, 1.1, lit ? '#e0b94e' : '#6b9aac')
  if (resident !== null) out += s.stand(doorX + 2.7, d + 2.1, 0, residentArt(resident), 0.92)
  if (fence) out += fenceArt(s, d + 3.4, -1, w + 1, doorX - 0.15)
  return out
}

/** 顔のまわりだけの絵（64 × 64）と、立ち姿（76 × 112）。 */
export const faceArt = (resident: Resident) =>
  group(residentArt(resident), 'transform="translate(32 108) scale(.94)"')
export const standingArt = (resident: Resident) =>
  group(residentArt(resident), 'transform="translate(38 108) scale(1.02)"')

export interface TownHouse extends OutsideView {
  id: number
  /** 押せることを伝える名前（お題）。 */
  label: string
  done: boolean
}

const LOT = 8
const TOWN_K = 22
const TOWN_WIDTH = 1160
const MIN_ROWS = 4
const TOP = 128

/** 敷地の中心（画面の上の段から。1 段おきに 3 軒と 4 軒）。 */
function lotsOf(rows: number): { x: number; y: number; row: number }[] {
  const lots: { x: number; y: number; row: number }[] = []
  for (let row = 0; row < rows; row++) {
    const columns = row % 2 === 0 ? [-2, 0, 2] : [-3, -1, 1, 3]
    for (const column of columns) {
      lots.push({ x: ((row + column) / 2) * LOT, y: ((row - column) / 2) * LOT, row })
    }
  }
  return lots
}

/** はじめの 4 段は真ん中に近い所から、その先は上の段から順に建てる。 */
function lotOrder(rows: number) {
  const middle = (lot: { x: number; y: number; row: number }) =>
    lot.row < MIN_ROWS ? Math.abs(lot.x - lot.y) / 2 + Math.abs(lot.row - 1.4) * 6 : lot.row * 1000
  return lotsOf(rows).sort((a, b) => middle(a) - middle(b))
}

/** 街の家 1 軒（敷地の中心が x, y）。 */
function townHouse(s: Iso, house: TownHouse, cx: number, cy: number): string {
  const rooms = house.size === 'one' ? 1 : SIZE_RULE[house.size].max
  const w = 1.5 + 1.5 * rooms
  const d = 2.6
  const x = cx - w / 2
  const y = cy - d / 2 - 0.4
  const [wall, roof] = HOUSE_COLORS[house.id % HOUSE_COLORS.length] ?? HOUSE_COLORS[0]
  if (!house.done) return scaffold(s, x, y, w, d, wall)
  const h = 2
  const o = 0.28
  const lit = house.lights.includes(true)
  let out =
    s.poly(
      [
        [x + w, y + 0.2],
        [x + w + 1.1, y + 0.7],
        [x + w + 1.1, y + d + 0.4],
        [x + 0.6, y + d + 0.8],
        [x, y + d],
      ],
      'rgba(20,40,40,.16)',
    ) +
    s.box(x, y, 0, w, d, h, wall) +
    s.poly(
      [
        [x - o, y - o, h],
        [x + w + o, y - o, h],
        [x + w + o, y + d / 2, h + 1.45],
        [x - o, y + d / 2, h + 1.45],
      ],
      dark(roof, 0.24),
    ) +
    s.poly(
      [
        [x + w, y, h],
        [x + w, y + d, h],
        [x + w, y + d / 2, h + 1.45],
      ],
      dark(wall, 0.26),
    ) +
    s.poly(
      [
        [x - o, y + d + o, h - 0.1],
        [x + w + o, y + d + o, h - 0.1],
        [x + w + o, y + d / 2, h + 1.45],
        [x - o, y + d / 2, h + 1.45],
      ],
      roof,
    ) +
    s.faceY(x - o, y + d + o, h - 0.28, w + 2 * o, 0.18, dark(roof, 0.2))
  for (let i = 0; i < rooms; i++) {
    out +=
      s.faceY(x + 0.35 + 1.5 * i, y + d, 0.75, 0.95, 0.85, PAPER) +
      s.faceY(x + 0.45 + 1.5 * i, y + d, 0.85, 0.75, 0.65, house.lights[i] ? '#ffd34f' : '#7fb3c4')
  }
  out +=
    s.faceY(x + w - 0.95, y + d, 0, 0.65, 1.3, '#7a4a30') +
    s.faceX(x + w, y + 0.8, 0.8, 0.9, 0.8, PAPER) +
    s.faceX(x + w, y + 0.9, 0.9, 0.7, 0.6, lit ? '#e0b94e' : '#6b9aac')
  if (house.fence) {
    for (let i = 0; i <= w / 0.62; i++) {
      out += s.box(x - 0.2 + i * 0.62, y + d + 1.15, 0, 0.14, 0.14, 0.7, PAPER)
    }
    out += s.box(x - 0.2, y + d + 1.2, 0.38, w, 0.07, 0.14, PAPER)
  }
  if (house.resident === null) return out
  return out + s.stand(x + w + 0.9, y + d + 0.9, 0, residentArt(house.resident), 0.62)
}

/** 建てかけの家（足場つき）。 */
function scaffold(s: Iso, x: number, y: number, w: number, d: number, wall: string): string {
  const wood = '#c98a4a'
  const posts = [0, 0.5, 1].map((q) =>
    s.box(x - 0.2 + q * (w + 0.2), y + d + 0.2, 0, 0.16, 0.16, 3, wood),
  )
  return (
    s.floor(x - 0.6, y - 0.4, w + 1.4, d + 1.4, '#e3d3a6') +
    s.box(x, y, 0, w, d, 1.3, wall) +
    posts.join('') +
    s.box(x - 0.4, y + d + 0.2, 1.2, w + 0.8, 0.2, 0.16, wood) +
    s.box(x - 0.4, y + d + 0.2, 2.4, w + 0.8, 0.2, 0.16, wood)
  )
}

/** 街。建てた順に敷地へ置き、足りなくなれば下へ広がる。 */
export function townScene(
  houses: readonly TownHouse[],
  words: SceneWords,
): { body: string; width: number; height: number } {
  let rows = MIN_ROWS
  while (lotsOf(rows).length < houses.length + 1) rows += 1
  const s = new Iso(TOWN_WIDTH / 2, TOP, TOWN_K)
  const height = TOP + (rows - 1) * LOT * 0.5 * TOWN_K + 110
  const edge = rows * LOT + 60
  let out = rect(0, 0, TOWN_WIDTH, height, GRASS)
  // 道は敷地と敷地の間（どちらの向きも）
  for (let i = -4; i <= rows + 4; i++) {
    const at = (i - 0.5) * LOT
    if (i % 2 !== 0) continue
    out += s.floor(at - 0.7, -edge, 1.4, edge * 2, PATH)
    out += s.floor(-edge, at - 0.7, edge * 2, 1.4, PATH)
  }
  const order = lotOrder(rows)
  const things: { depth: number; art: string }[] = []
  for (const [i, lot] of order.entries()) {
    const house = houses[i]
    const { x, y } = lot
    out += s.floor(x - 3, y - 2.7, 6, 5.4, '#a5da92')
    if (house !== undefined) {
      const label = escapeText(house.label)
      things.push({
        depth: x + y,
        art: `<a href="#/town/${house.id}" class="lot" aria-label="${label}"><title>${label}</title>${townHouse(s, house, x, y)}</a>`,
      })
    } else if (i === houses.length) {
      const [a, b] = s.at(x, y)
      out +=
        s.floor(
          x - 2.4,
          y - 1.8,
          4.8,
          3.6,
          LAWN,
          0,
          `stroke="${PAPER}" stroke-width="4" stroke-dasharray="10 8"`,
        ) + text(a, b + 5, words.nextHouse, INK, 15)
    } else {
      // 空いている敷地は木立と池
      if (i === houses.length + 3) {
        const [a, b] = s.at(x, y)
        out += oval(a, b, 72, 30, '#e9dcb4') + oval(a, b - 1, 62, 24, '#58b7b0')
      } else {
        for (const [dx, dy, k] of [
          [-1.6, 0.4, 1],
          [0.6, -1.2, 1.15],
          [1.4, 1, 0.9],
        ] as const) {
          things.push({ depth: x + y + dx + dy, art: s.tree(x + dx, y + dy, k) })
        }
      }
    }
    things.push({ depth: x + y - 5, art: s.tree(x - 2.7, y - 2.3, 0.8) })
  }
  out += things
    .sort((a, b) => a.depth - b.depth)
    .map((t) => t.art)
    .join('')
  return { body: out, width: TOWN_WIDTH, height }
}
