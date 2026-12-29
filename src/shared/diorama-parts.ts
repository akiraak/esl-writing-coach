import type { HouseItem, Resident } from './house.js'

/**
 * 街の絵の部品（SVG の文字列。`docs/plans/archive/essay-town.md` の「デザイン」）。箱・円柱・面に貼る絵の 3 つから組む。
 * 斜めの向き・光（左の面が明るく、右の面が暗い）をそろえる。外部の画像やフォントは使わない。
 *
 * 数と決まった色だけで組み、**外から来る文字は `text()` だけ**を通す（ここで `<` などを逃がす）。
 * DOM にするのは `src/browser/svg.ts`。
 */

const n = (value: number) => String(Math.round(value * 1000) / 1000)

export const rect = (x: number, y: number, w: number, h: number, fill: string, r = 0, more = '') =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${r}" fill="${fill}" ${more}/>`
export const path = (d: string, fill: string, more = '') =>
  `<path d="${d}" fill="${fill}" ${more}/>`
export const line = (d: string, color: string, w = 3, more = '') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`
export const circle = (x: number, y: number, r: number, fill: string, more = '') =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" ${more}/>`
export const oval = (x: number, y: number, rx: number, ry: number, fill: string, more = '') =>
  `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}" ${more}/>`
export const group = (body: string, attrs: string) => `<g ${attrs}>${body}</g>`

export function escapeText(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replace(/[^\P{Cc}\s]/gu, '')
}

export const text = (x: number, y: number, value: string, color: string, size: number) =>
  `<text x="${n(x)}" y="${n(y)}" text-anchor="middle" font-size="${size}" fill="${color}">${escapeText(value)}</text>`

function mix(color: string, other: string, amount: number): string {
  const part = (hex: string, i: number) => Number.parseInt(hex.slice(i, i + 2), 16)
  return `#${[1, 3, 5]
    .map((i) =>
      Math.round(part(color, i) + (part(other, i) - part(color, i)) * amount)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
}
export const dark = (color: string, amount = 0.18) => mix(color, '#1b1a33', amount)
export const light = (color: string, amount = 0.2) => mix(color, '#ffffff', amount)

type Point = readonly [x: number, y: number, z?: number]

/** 斜め上から見た座標。x は右下へ、y は左下へ、z は上へ。 */
export class Iso {
  readonly cx: number
  readonly cy: number
  /** 1 目盛りの大きさ。 */
  readonly k: number

  constructor(cx: number, cy: number, k: number) {
    this.cx = cx
    this.cy = cy
    this.k = k
  }

  at(x: number, y: number, z = 0): [number, number] {
    const { cx, cy, k } = this
    return [cx + (x - y) * 0.866 * k, cy + (x + y) * 0.5 * k - z * k]
  }

  p(x: number, y: number, z = 0): string {
    return this.at(x, y, z)
      .map((v) => v.toFixed(1))
      .join(' ')
  }

  outline(points: readonly Point[]): string {
    return `M${points.map((q) => this.p(...q)).join('L')}z`
  }

  poly(points: readonly Point[], fill: string, more = ''): string {
    return path(this.outline(points), fill, more)
  }

  /** 床に敷いた四角。 */
  floor(x: number, y: number, w: number, d: number, fill: string, z = 0, more = ''): string {
    return this.poly(
      [
        [x, y, z],
        [x + w, y, z],
        [x + w, y + d, z],
        [x, y + d, z],
      ],
      fill,
      more,
    )
  }

  /** 手前（左下）を向いた面。 */
  faceY(x: number, y: number, z: number, w: number, h: number, fill: string): string {
    return this.poly(
      [
        [x, y, z],
        [x + w, y, z],
        [x + w, y, z + h],
        [x, y, z + h],
      ],
      fill,
    )
  }

  /** 右下を向いた面。 */
  faceX(x: number, y: number, z: number, d: number, h: number, fill: string): string {
    return this.poly(
      [
        [x, y, z],
        [x, y + d, z],
        [x, y + d, z + h],
        [x, y, z + h],
      ],
      fill,
    )
  }

  box(x: number, y: number, z: number, w: number, d: number, h: number, color: string): string {
    return (
      this.faceY(x, y + d, z, w, h, dark(color, 0.1)) +
      this.faceX(x + w, y, z, d, h, dark(color, 0.26)) +
      this.floor(x, y, w, d, light(color, 0.16), z + h)
    )
  }

  disc(x: number, y: number, z: number, r: number, fill: string, more = ''): string {
    const [a, b] = this.at(x, y, z)
    return oval(a, b, r * 1.225 * this.k, r * Math.SQRT1_2 * this.k, fill, more)
  }

  cylinder(x: number, y: number, z: number, r: number, h: number, color: string): string {
    const [cx, cy] = this.at(x, y, z)
    const a = r * 1.225 * this.k
    const b = r * Math.SQRT1_2 * this.k
    const top = n(cy - h * this.k)
    const right = `${n(cx + a)} ${n(cy)}V${top}`
    return (
      path(
        `M${n(cx - a)} ${n(cy)}A${n(a)} ${n(b)} 0 0 0 ${right}H${n(cx - a)}z`,
        dark(color, 0.1),
      ) +
      path(`M${n(cx)} ${n(cy + b)}A${n(a)} ${n(b)} 0 0 0 ${right}H${n(cx)}z`, dark(color, 0.24)) +
      oval(cx, cy - h * this.k, a, b, light(color, 0.16))
    )
  }

  /** 手前を向いた面に貼る絵（1 目盛り = 1、下向きが正）。 */
  onY(x: number, y: number, z: number, art: string): string {
    const [a, b] = this.at(x, y, z)
    const { k } = this
    return group(art, `transform="matrix(${n(0.866 * k)} ${n(0.5 * k)} 0 ${k} ${n(a)} ${n(b)})"`)
  }

  onX(x: number, y: number, z: number, art: string): string {
    const [a, b] = this.at(x, y, z)
    const { k } = this
    return group(art, `transform="matrix(${n(0.866 * k)} ${n(-0.5 * k)} 0 ${k} ${n(a)} ${n(b)})"`)
  }

  /** 正面を向いたまま立てる絵（人・なべなど。25 の大きさを 1 とする）。 */
  stand(x: number, y: number, z: number, art: string, scale = 1): string {
    const [a, b] = this.at(x, y, z)
    return group(art, `transform="translate(${n(a)} ${n(b)}) scale(${n((this.k / 25) * scale)})"`)
  }

  tree(x: number, y: number, size = 1, color = '#3f9a72'): string {
    const [a, b] = this.at(x, y)
    const r = this.k * 0.62 * size
    const shade = `M${n(a)} ${n(b - r * 2.7)}A${n(r)} ${n(r)} 0 0 1 ${n(a)} ${n(b - r * 0.7)}A${n(r * 1.3)} ${n(r * 1.3)} 0 0 0 ${n(a)} ${n(b - r * 2.7)}z`
    return (
      oval(a + r * 0.5, b, r * 1.1, r * 0.42, 'rgba(20,40,40,.2)') +
      rect(a - r * 0.14, b - r * 0.9, r * 0.28, r * 0.9, '#7a5236') +
      circle(a, b - r * 1.7, r, color) +
      path(shade, dark(color, 0.16)) +
      circle(a - r * 0.35, b - r * 2, r * 0.28, light(color, 0.28))
    )
  }
}

type Hair = 'bob' | 'bun' | 'short' | 'side' | 'curl' | 'pony'

const SHORT = 'M-14-82C-18-103 14-106 15-84C10-91-2-93-14-82z'
const HAIR_FRONT: Readonly<Record<Exclude<Hair, 'curl'>, string>> = {
  bob: 'M-15-79C-17-103 17-103 15-79C11-90 2-92-4-91C-8-88-12-85-15-79z',
  bun: 'M-14-82C-15-101 15-101 14-82C8-91-8-91-14-82z',
  short: SHORT,
  side: 'M-14-81C-18-102 15-107 15-83C12-90 6-93-2-94C-8-93-12-89-14-81z',
  pony: 'M-15-81C-17-103 17-103 15-81C8-92-6-93-15-81z',
}

function curls(color: string, points: readonly [number, number][], r: number): string {
  return points.map(([x, y]) => circle(x, y, r, color)).join('')
}

function hairBack(style: Hair, color: string): string {
  if (style === 'bob') {
    return path('M-18-82C-20-108 20-108 18-82L19-64C12-59-12-59-19-64z', dark(color, 0.25))
  }
  if (style === 'bun') return circle(0, -104, 8, dark(color, 0.2))
  if (style === 'pony') {
    return path('M10-98C30-102 30-72 22-62C22-74 18-82 8-88z', dark(color, 0.2))
  }
  if (style !== 'curl') return ''
  const points: [number, number][] = [
    [-15, -84],
    [15, -84],
    [-17, -73],
    [17, -73],
  ]
  return curls(dark(color, 0.15), points, 8)
}

function hairFront(style: Hair, color: string): string {
  if (style !== 'curl') return path(HAIR_FRONT[style], color)
  const points: [number, number][] = [
    [-12, -92],
    [-4, -97],
    [5, -97],
    [12, -91],
  ]
  return curls(color, points, 7.5)
}

interface Look {
  coat: string
  hair: string
  style: Hair
  skin: string
  pants: string
  /** 持ち物・着ているもの。 */
  extra: string
}

/** 人（背丈 100、足もとが原点）。右半分を影にする。 */
function person({ coat, hair, style, skin, pants, extra }: Look): string {
  return (
    hairBack(style, hair) +
    oval(0, 0, 22, 5, 'rgba(20,20,40,.18)') +
    rect(-10, -28, 8, 27, pants, 3) +
    rect(2, -28, 8, 27, dark(pants), 3) +
    rect(-13, -5, 12, 5, '#2a2433', 2) +
    rect(1, -5, 12, 5, '#2a2433', 2) +
    path('M-16-24C-18-54-12-63 0-63S18-54 16-24z', coat) +
    path('M3-24L3-63C13-62 18-54 16-24z', dark(coat, 0.16)) +
    line('M-14-54C-20-45-20-37-17-30', dark(coat, 0.1), 6) +
    line('M14-54C20-45 20-37 17-30', dark(coat, 0.24), 6) +
    circle(-17, -28, 3.4, skin) +
    circle(17, -28, 3.4, dark(skin, 0.08)) +
    rect(-4, -70, 8, 10, dark(skin, 0.12)) +
    path('M-5-63L0-55 5-63z', light(skin, 0.5)) +
    oval(0, -81, 13.5, 14.5, skin) +
    hairFront(style, hair) +
    circle(-5, -80, 1.7, '#2a2433') +
    circle(5, -80, 1.7, '#2a2433') +
    oval(-8.5, -75, 2.6, 1.7, '#e58a72', 'opacity=".55"') +
    oval(8.5, -75, 2.6, 1.7, '#e58a72', 'opacity=".55"') +
    line('M-3.5-73.5C-1.5-71 1.5-71 3.5-73.5', '#7a3b30', 1.6) +
    extra
  )
}

const LENS = 'stroke="#5a4a40" stroke-width="1.3"'
const LOOKS: Readonly<Record<Resident, Look>> = {
  emma: {
    coat: '#d2563f',
    hair: '#4b2e25',
    style: 'bob',
    skin: '#eab98f',
    pants: '#39405a',
    extra: rect(12, -32, 14, 11, '#7a4a2b', 2) + line('M15-32v-4h8v4', '#5a3520', 2),
  },
  leo: {
    coat: '#2f7f86',
    hair: '#2b2530',
    style: 'short',
    skin: '#c98f63',
    pants: '#39405a',
    extra: rect(-22, -58, 9, 26, '#e0a13a', 4),
  },
  rosa: {
    coat: '#8a5a9e',
    hair: '#d9d3cf',
    style: 'bun',
    skin: '#e6b491',
    pants: '#6b5a4a',
    extra:
      circle(-5, -80, 4, 'none', LENS) +
      circle(5, -80, 4, 'none', LENS) +
      line('M-1-80h2', '#5a4a40', 1.3) +
      line('M20-30L25-1', '#7a4a2b', 3),
  },
  ken: {
    coat: '#5b8a4a',
    hair: '#3a2a22',
    style: 'side',
    skin: '#eab98f',
    pants: '#4a5570',
    extra:
      path('M-9-73C-8-64 8-64 9-73C4-70-4-70-9-73z', '#3a2a22', 'opacity=".85"') +
      circle(19, -24, 7, '#b98350') +
      circle(19, -34, 5, '#b98350') +
      circle(15, -38, 2, '#96623b') +
      circle(23, -38, 2, '#96623b'),
  },
  mia: {
    coat: '#e0a13a',
    hair: '#2b2024',
    style: 'curl',
    skin: '#b07850',
    pants: '#3b5a6a',
    extra:
      path('M8-40l9-3 8 3 8-3v16l-8 3-8-3-9 3z', '#fffdf5') +
      line('M17-43v16M25-40v16', '#8fb3bd', 1.5) +
      line('M11-32l7-4 7 5', '#d2563f', 1.6),
  },
  omar: {
    coat: '#fffdf5',
    hair: '#2a2433',
    style: 'side',
    skin: '#c08a5e',
    pants: '#39405a',
    extra:
      path('M-10-56H10L13-20H-13z', '#2f6f62') +
      rect(-6, -40, 12, 9, '#245a50', 2) +
      line('M-8-57L-5-64M8-57L5-64', '#2f6f62', 2.5) +
      path('M-6-76C-3-79 3-79 6-76C3-74-3-74-6-76z', '#2a2433'),
  },
  yuki: {
    coat: '#34466e',
    hair: '#2b2530',
    style: 'pony',
    skin: '#efc39c',
    pants: '#34466e',
    extra:
      path('M-5-62L0-50 5-62 3-52 0-48-3-52z', '#d2563f') +
      rect(-26, -42, 13, 17, '#4178a8', 1.5) +
      rect(-24, -40, 9, 3, '#fffdf5'),
  },
  sam: {
    coat: '#4fa5a0',
    hair: '#8a5530',
    style: 'side',
    skin: '#e6b08a',
    pants: '#3f8b87',
    extra:
      line('M-7-62C-8-46 7-46 7-62M0-50v10', '#2a3a4a', 2) +
      circle(0, -38, 3, '#c8d0d6') +
      rect(5, -48, 7, 6, '#fffdf5', 1),
  },
}

export const residentArt = (resident: Resident) => person(LOOKS[resident])

/** 家具の「人」（その家に住む人ではなく、書いた文に出てくる人）。 */
const VISITOR = person({
  coat: '#4178a8',
  hair: '#8b8580',
  style: 'short',
  skin: '#eab98f',
  pants: '#39405a',
  extra: '',
})

const WOOD = '#c98a55'

/** 家具を 1 つ描く道具（置き場の中心からのずれで指定する）。 */
interface Tools {
  s: Iso
  x: number
  y: number
  box(dx: number, dy: number, z: number, w: number, d: number, h: number, c: string): string
  onY(dx: number, dy: number, z: number, art: string): string
  onX(dx: number, dy: number, z: number, art: string): string
  stand(z: number, art: string, scale?: number): string
}

/** 台・机（天板の高さ `h`）。 */
function table({ box }: Tools, x: number, y: number, w: number, d: number, h: number): string {
  const legs: [number, number][] = [
    [0.08, 0.08],
    [w - 0.24, 0.08],
    [0.08, d - 0.24],
    [w - 0.24, d - 0.24],
  ]
  return (
    legs.map(([i, j]) => box(x + i, y + j, 0, 0.16, 0.16, h - 0.14, dark(WOOD, 0.12))).join('') +
    box(x, y, h - 0.14, w, d, 0.14, WOOD)
  )
}

const POT =
  path('M-20-20H20L17 0C17 3-17 3-17 0z', '#d8642f') +
  path('M5-20H20L17 0C17 2 8 2 5 2z', '#b24a22') +
  rect(-23, -24, 46, 5, '#8e3a1a', 2.5) +
  rect(-4, -29, 8, 5, '#8e3a1a', 2) +
  line('M-8-35c-5-5 5-8 0-14M8-35c-5-5 5-8 0-14', '#ffffff', 2.5, 'opacity=".8"')

const ITEMS: Readonly<Record<HouseItem, (t: Tools) => string>> = {
  pot: (t) =>
    table(t, -0.9, -0.75, 1.8, 1.5, 1) +
    t.stand(1, group(POT, 'transform="translate(0 3) scale(.85)"')),
  cup: ({ s, x, y, stand }) =>
    s.cylinder(x, y, 0, 0.12, 0.9, '#96623b') +
    s.cylinder(x, y, 0.9, 0.78, 0.1, WOOD) +
    stand(
      1,
      line('M-7-34c-5-5 5-8 0-14M7-34c-5-5 5-8 0-14', '#fffdf5', 2.5, 'opacity=".85"') +
        line('M9-16c10-2 10 11 0 10', '#fffdf5', 3.5) +
        path('M-11-20H11L9 0C8 4-8 4-9 0z', '#fffdf5') +
        path('M3-20H11L9 0C8 3 4 3 3 3z', '#d9d5c8') +
        oval(0, -20, 11, 4, '#7a4a2b'),
    ),
  piggy: (t) =>
    table(t, -0.75, -0.7, 1.5, 1.4, 0.7) +
    t.stand(
      0.7,
      rect(-13, -7, 6, 9, '#d97f8c', 2) +
        rect(6, -7, 6, 9, '#c96b79', 2) +
        oval(0, -17, 20, 15, '#f0a0ab') +
        path('M4-31C20-28 24-6 6-3C14-10 14-24 4-31z', '#dd8794') +
        path('M-15-27l-2-11 10 5z', '#dd8794') +
        oval(-18, -15, 5, 6, '#dd8794') +
        circle(-19, -17, 1.2, '#7a3b45') +
        circle(-19, -13, 1.2, '#7a3b45') +
        circle(-9, -21, 1.8, '#3a2a30') +
        rect(-3, -32, 11, 3, '#a34f5d', 1) +
        circle(3, -39, 6, '#ffd34f', 'stroke="#c98f1a" stroke-width="1.5"'),
    ),
  clock: ({ box, onY }) =>
    box(-0.45, -0.35, 0, 0.9, 0.7, 3, '#96623b') +
    onY(
      -0.45,
      0.35,
      3,
      circle(0.45, 0.48, 0.34, '#fffdf5') +
        line('M.45.48V.24M.45.48L.62.56', '#2a2433', 0.06) +
        rect(0.2, 1.1, 0.5, 1.5, '#6a4128', 0.04) +
        line('M.45 1.1V2', '#ffd34f', 0.05) +
        circle(0.45, 2.1, 0.15, '#ffd34f'),
    ),
  calendar: ({ box, onY }) =>
    box(-0.7, -0.1, 0, 0.12, 0.2, 2.3, '#96623b') +
    box(0.58, -0.1, 0, 0.12, 0.2, 2.3, '#96623b') +
    box(-0.8, -0.05, 0.7, 1.6, 0.14, 1.6, '#fffdf5') +
    onY(
      -0.8,
      0.09,
      2.3,
      rect(0, 0, 1.6, 0.38, '#e0583f') +
        [0, 1, 2, 3]
          .flatMap((i) =>
            [0, 1, 2].map((j) =>
              rect(
                0.16 + i * 0.34,
                0.52 + j * 0.34,
                0.22,
                0.2,
                i === 2 && j === 1 ? '#ffd34f' : '#c5d3da',
              ),
            ),
          )
          .join(''),
    ),
  bed: ({ box }) =>
    box(-0.85, -1, 0, 1.7, 0.14, 1.3, '#96623b') +
    box(-0.8, -0.86, 0, 1.6, 1.9, 0.35, WOOD) +
    box(-0.75, -0.84, 0.35, 1.5, 1.84, 0.25, '#fffdf5') +
    box(-0.55, -0.76, 0.6, 1.1, 0.5, 0.16, '#fffdf5') +
    box(-0.78, -0.1, 0.58, 1.56, 1.14, 0.12, '#5b8fc4'),
  sofa: ({ box }) =>
    box(-0.95, -0.6, 0, 1.9, 0.35, 1.25, '#d2694f') +
    box(-0.95, -0.25, 0, 1.9, 0.8, 0.55, '#e0795c') +
    box(-0.98, -0.6, 0, 0.28, 1.2, 0.8, '#d2694f') +
    box(0.7, -0.6, 0, 0.28, 1.2, 0.8, '#d2694f'),
  tv: ({ box, onY }) =>
    box(-0.95, -0.4, 0, 1.9, 0.8, 0.6, WOOD) +
    box(-0.8, -0.12, 0.7, 1.6, 0.14, 1.15, '#2a3038') +
    onY(
      -0.8,
      0.02,
      1.85,
      rect(0.08, 0.08, 1.44, 0.97, '#7fc6d6') +
        path('M.08 1.05V.7L.5.4.9.75 1.15.55 1.52.85V1.05z', '#4b9a72') +
        circle(1.2, 0.3, 0.13, '#ffd34f'),
    ),
  computer: (t) =>
    table(t, -0.95, -0.65, 1.9, 1.3, 1) +
    t.box(-0.12, -0.35, 1, 0.24, 0.15, 0.25, '#8d959c') +
    t.box(-0.65, -0.35, 1.2, 1.3, 0.12, 0.9, '#2a3038') +
    t.onY(
      -0.65,
      -0.23,
      2.1,
      rect(0.07, 0.07, 1.16, 0.72, '#fffdf5') +
        line('M.2.25H.9M.2.42H1.05M.2.59H.7', '#3a6ea8', 0.07),
    ) +
    t.box(-0.5, 0.1, 1, 1, 0.32, 0.06, '#e8e4da'),
  phone: ({ s, x, y, box, onY }) =>
    s.cylinder(x, y, 0, 0.6, 0.6, '#e8b84a') +
    box(-0.42, -0.08, 0.6, 0.84, 0.14, 1.6, '#2a3038') +
    onY(
      -0.42,
      0.06,
      2.2,
      rect(0.07, 0.1, 0.7, 1.36, '#dff0f4', 0.06) +
        rect(0.15, 0.25, 0.42, 0.24, '#4fa57a', 0.08) +
        rect(0.27, 0.6, 0.42, 0.24, '#5b8fc4', 0.08) +
        rect(0.15, 0.95, 0.42, 0.24, '#4fa57a', 0.08),
    ),
  books: ({ box, onY }) => {
    const colors = ['#e0583f', '#3a6ea8', '#ffd34f', '#4fa57a', '#fffdf5', '#8a5a9e']
    const shelves = [0, 1, 2].map((j) => {
      const books = colors.map((_, i) => {
        const short = ((i * j + i) % 3) * 0.06
        const color = colors[(i * 2 + j) % 6] ?? WOOD
        return rect(0.14 + i * 0.215, 0.24 + j * 0.69 + short, 0.19, 0.5 - short, color)
      })
      return books.join('') + rect(0.1, 0.74 + j * 0.69, 1.4, 0.08, WOOD)
    })
    return (
      box(-0.8, -0.35, 0, 1.6, 0.7, 2.35, WOOD) +
      onY(-0.8, 0.35, 2.35, rect(0.1, 0.1, 1.4, 2.1, '#6f4327') + shelves.join(''))
    )
  },
  globe: ({ s, x, y, stand }) =>
    s.cylinder(x, y, 0, 0.5, 0.12, '#96623b') +
    stand(
      0.12,
      rect(-2.5, -16, 5, 16, '#7a4a2b') +
        circle(0, -36, 20, '#5aa9c9') +
        path(
          'M-14-46C-6-56 4-52 2-44S-10-36-14-46zM2-34C12-38 18-30 12-23S-2-26 2-34zM-13-30c5-2 8 3 5 8z',
          '#6fb56a',
        ) +
        path('M4-56A20 20 0 0 1 4-16A28 28 0 0 0 4-56z', '#1b1a33', 'opacity=".14"') +
        line('M-15-54A25 25 0 1 0 17-54', '#c98f1a', 3),
    ),
  suitcase: ({ box, onY, onX, stand }) =>
    box(-0.7, -0.35, 0.1, 1.4, 0.7, 1.45, '#e8963a') +
    onY(
      -0.7,
      0.35,
      1.55,
      rect(0.25, 0, 0.14, 1.45, '#a85f1c') +
        rect(1.01, 0, 0.14, 1.45, '#a85f1c') +
        circle(0.7, 0.72, 0.2, '#fffdf5') +
        path('M.58.74L.84.6.78.86.7.76z', '#3a6ea8'),
    ) +
    onX(0.7, 0.35, 1.55, rect(0.12, 0.5, 0.45, 0.3, '#5b8fc4', 0.04)) +
    stand(1.55, line('M-8-1v-10H8v10', '#6a4128', 4)),
  bicycle: ({ onY }) => {
    const tire = 'stroke="#2a3038" stroke-width=".09"'
    return onY(
      -1,
      0.1,
      1.75,
      circle(0.42, 1.3, 0.42, 'none', tire) +
        circle(1.6, 1.3, 0.42, 'none', tire) +
        line('M.42 1.3L.75.6H1.4L1 1.3zM.75.6L1 1.3M1.6 1.3L1.36.35', '#e0583f', 0.1) +
        line('M.6.52H.9M1.36.35L1.62.28', '#2a3038', 0.11),
    )
  },
  ball: ({ s, x, y, stand }) =>
    s.disc(x + 0.1, y + 0.1, 0, 0.5, '#14282a', 'opacity=".22"') +
    stand(
      0,
      circle(0, -15, 15, '#fffdf5') +
        path(
          'M0-22l6 4.5-2.3 7h-7.4L-6-17.5zM-14-19l4-5 1 6-4 3zM14-19l-4-5-1 6 4 3zM-6-2l-3-4 5-2zM6-2l3-4-5-2z',
          '#2a3038',
        ) +
        path('M4-29.5A15 15 0 0 1 4-.5A22 22 0 0 0 4-29.5z', '#1b1a33', 'opacity=".12"'),
    ),
  scale: ({ s, x, y, box }) =>
    box(-0.7, -0.7, 0, 1.4, 1.4, 0.22, '#e8eef0') +
    s.floor(x - 0.35, y - 0.55, 0.7, 0.35, '#2a3038', 0.22) +
    s.poly(
      [
        [x - 0.02, y - 0.5, 0.22],
        [x + 0.05, y - 0.5, 0.22],
        [x + 0.12, y - 0.24, 0.22],
        [x + 0.05, y - 0.24, 0.22],
      ],
      '#ffd34f',
    ) +
    s.floor(x - 0.5, y, 0.4, 0.55, '#a9cfe2', 0.22) +
    s.floor(x + 0.1, y, 0.4, 0.55, '#a9cfe2', 0.22),
  plant: ({ s, x, y, stand }) =>
    s.cylinder(x, y, 0, 0.42, 0.6, '#d2694f') +
    stand(
      0.6,
      path('M0 0C-26-8-30-28-24-38C-10-32-2-18 0 0z', '#4fa57a') +
        path('M0 0C26-8 30-28 24-38C10-32 2-18 0 0z', '#3a8763') +
        path('M0 2C-14-20-10-46 0-54C10-46 14-20 0 2z', '#5fb98a') +
        line('M0 0V-44', '#3a8763', 1.5),
    ),
  dog: ({ s, x, y, stand }) =>
    s.disc(x, y, 0, 0.6, '#14282a', 'opacity=".18"') +
    stand(
      0,
      line('M14-16c10-4 10-14 7-18', '#c98a4a', 5) +
        path('M-10 0C-14-24 4-28 13-18C19-10 18 0 16 0z', '#d89a58') +
        rect(-11, -12, 6, 13, '#d89a58', 3) +
        rect(8, -8, 7, 9, '#b97c3e', 3) +
        circle(-9, -29, 12, '#d89a58') +
        path(
          'M-20-36C-27-32-26-20-21-18C-17-22-16-30-20-36zM-1-38C6-36 7-24 2-20C-3-24-4-32-1-38z',
          '#8a5530',
        ) +
        oval(-12, -24, 6, 4.5, '#fffdf5') +
        circle(-13, -27, 2, '#2a2433') +
        circle(-14, -32, 1.5, '#2a2433') +
        circle(-6, -32, 1.5, '#2a2433') +
        rect(-15, -19, 13, 3.5, '#e0583f', 1.5),
    ),
  guitar: ({ s, x, y, stand }) =>
    s.cylinder(x, y, 0, 0.5, 0.1, '#5a4a40') +
    stand(
      0.1,
      group(
        rect(-2.5, -72, 5, 40, '#5a3520') +
          rect(-4.5, -80, 9, 11, '#7a4a2b', 2) +
          path('M0-38C-13-40-13-26-9-23C-20-18-17 1 0 1S20-18 9-23C13-26 13-40 0-38z', '#e8963a') +
          circle(0, -22, 5, '#5a3520') +
          rect(-6, -9, 12, 3, '#5a3520') +
          line('M-1-70V-8M1.2-70V-8', '#fffdf5', 0.7),
        'transform="rotate(8)"',
      ),
    ),
  gift: ({ box, onY, onX, stand }) =>
    box(-0.6, -0.6, 0, 1.2, 1.2, 1, '#5b8fc4') +
    box(-0.66, -0.66, 1, 1.32, 1.32, 0.22, '#6d9fd2') +
    onY(-0.66, 0.66, 1.22, rect(0.54, 0, 0.24, 1.22, '#ffd34f')) +
    onX(0.66, 0.66, 1.22, rect(0.54, 0, 0.24, 1.22, '#e0b03a')) +
    stand(
      1.25,
      path('M0 0C-20 2-20-18-9-15S0-4 0 0zM0 0C20 2 20-18 9-15S0-4 0 0z', '#ffd34f') +
        circle(0, -2, 4, '#e0b03a'),
    ),
  blocks: ({ box, onY }) => {
    const letter = (value: string, color: string) =>
      `<text x=".35" y=".53" text-anchor="middle" font-size=".5" font-weight="700" fill="${color}">${value}</text>`
    return (
      box(-0.8, -0.35, 0, 0.7, 0.7, 0.7, '#e0583f') +
      onY(-0.8, 0.35, 0.7, letter('A', '#fffdf5')) +
      box(0.05, -0.35, 0, 0.7, 0.7, 0.7, '#3a6ea8') +
      onY(0.05, 0.35, 0.7, letter('B', '#fffdf5')) +
      box(-0.38, -0.35, 0.7, 0.7, 0.7, 0.7, '#ffd34f') +
      onY(-0.38, 0.35, 1.4, letter('C', '#26323a'))
    )
  },
  washer: ({ box, onY }) =>
    box(-0.7, -0.6, 0, 1.4, 1.2, 1.6, '#eef2f2') +
    onY(
      -0.7,
      0.6,
      1.6,
      rect(0.1, 0.1, 1.2, 0.2, '#c5d3da', 0.03) +
        circle(1.12, 0.2, 0.06, '#e0583f') +
        circle(0.7, 0.88, 0.45, '#8d9ba4') +
        circle(0.7, 0.88, 0.34, '#7fc6d6') +
        path('M.38.95C.5.85.6 1.03.72.93S.95.85 1.03.95A.34.34 0 0 1 .38.95z', '#fffdf5'),
    ),
  person: ({ stand }) => stand(0, VISITOR, 0.92),
  frame: ({ s, x, y, box, onY }) =>
    line(`M${s.p(x - 0.6, y, 0)}L${s.p(x, y - 0.1, 2.5)}L${s.p(x + 0.6, y, 0)}`, '#7a4a2b', 4) +
    box(-0.85, 0, 0.7, 1.7, 0.12, 1.35, '#96623b') +
    onY(
      -0.85,
      0.12,
      2.05,
      rect(0.12, 0.12, 1.46, 1.1, '#a9d3df') +
        path('M.12 1.22V.85L.55.5.9.85 1.15.65 1.58.95V1.22z', '#5f9a7a') +
        circle(1.25, 0.38, 0.13, '#ffd34f'),
    ),
}

/** 家具を、置き場の中心（x, y）に描く。 */
export function itemArt(s: Iso, item: HouseItem, x: number, y: number): string {
  return ITEMS[item]({
    s,
    x,
    y,
    box: (dx, dy, z, w, d, h, c) => s.box(x + dx, y + dy, z, w, d, h, c),
    onY: (dx, dy, z, art) => s.onY(x + dx, y + dy, z, art),
    onX: (dx, dy, z, art) => s.onX(x + dx, y + dy, z, art),
    stand: (z, art, scale) => s.stand(x, y, z, art, scale),
  })
}
