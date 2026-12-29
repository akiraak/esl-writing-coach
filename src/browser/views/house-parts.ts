import { faceArt, type SceneWords, standingArt } from '../../shared/diorama.js'
import {
  contentsOf,
  type EssaySentence,
  type HouseCard,
  type HousePart,
  type HouseState,
  placesFor,
  RESIDENT_INFO,
  type Resident,
  reasonsOf,
  SIZE_RULE,
} from '../../shared/house.js'
import type { Role } from '../../shared/outline-roles.js'
import type { DiffPiece } from '../../shared/word-diff.js'
import { h } from '../dom.js'
import { getLang, t } from '../i18n.js'
import { svgNode } from '../svg.js'

/** 街と家の画面で共用する小さな部品（`town.ts`・`house.ts`）。 */

/** 絵の中の文字（今の言語）。 */
export function sceneWords(): SceneWords {
  const { room, corner, here, sign, roof, door, nextHouse } = t().town
  return { room, corner, here, sign, roof, door, nextHouse }
}

export const face = (resident: Resident) =>
  h('span', { class: 'tw-face' }, svgNode(64, 64, faceArt(resident)))
export const standing = (resident: Resident) =>
  h('span', { class: 'tw-person' }, svgNode(76, 112, standingArt(resident)))

export const residentName = (resident: Resident) => RESIDENT_INFO[resident].name
export const residentLife = (resident: Resident) => RESIDENT_INFO[resident].life[getLang()]

/** 構成の役割の色のクラス（看板・反対の声などは灰）。 */
const ROLE_CLASS: Readonly<Record<Role, string>> = {
  topic: 'tw-ts',
  reason: 'tw-rs',
  example: 'tw-ex',
  conclusion: 'tw-cs',
}
export const roleClass = (role: Role | null) => (role === null ? 'tw-none' : ROLE_CLASS[role])

export interface PlanRow {
  part: HousePart
  label: string
  /** 授業の呼び方（TS・S1・D1・CS。無ければ空）。 */
  term: string
  depth: number
}

/** 設計図の行（家の並びのとおり。つながりは字下げで示す）。 */
export function planRows(state: HouseState): PlanRow[] {
  const m = t().town
  const one = state.size === 'one'
  const row = (part: HousePart, label: string, term = '', depth = 0): PlanRow => ({
    part,
    label,
    term,
    depth,
  })
  const pick = (card: HouseCard, term = '', depth = 0) =>
    state.parts.filter((p) => p.card === card).map((p) => row(p, m.parts[card], term, depth))
  const depthOf = (part: HousePart): number => {
    const parent = state.parts.find((p) => p.id === part.parent)
    return parent === undefined || parent.card === 'why' ? 0 : 1 + depthOf(parent)
  }
  const rooms = reasonsOf(state).flatMap((reason, i) => [
    row(reason, placeName(state, i), one ? `S${i + 1}` : 'TS', one ? 1 : 0),
    ...contentsOf(state, reason.id).map((p) =>
      row(p, m.parts[p.card], one ? `D${i + 1}` : 'D', depthOf(p) + (one ? 2 : 1)),
    ),
  ])
  return [
    ...pick('opinion'),
    ...pick('hook'),
    ...pick('thesis', 'TS'),
    ...pick('room', 'TS'),
    ...rooms,
    ...pick('but'),
    ...pick('answer', '', 1),
    ...pick('conclusion', 'CS'),
  ]
}

/** 理由の置き場の名前（部屋 1・コーナー 1）。 */
export function placeName(state: HouseState, index: number): string {
  const m = t().town
  return state.size === 'one' ? m.corner(index + 1) : m.room(index + 1)
}

/** 仕上げに進むのに足りないもの（無ければ null）。 */
export function todoText(state: HouseState): string | null {
  const m = t().town
  if (state.size === null) return null
  if (placesFor(state, 'answer').length > 0) return m.todo(m.todoAnswer)
  const reasons = reasonsOf(state)
  const empty = reasons.findIndex((r) => contentsOf(state, r.id).length === 0)
  if (empty >= 0) return m.todo(m.todoFill(placeName(state, empty)))
  if (reasons.length < SIZE_RULE[state.size].min) return m.todo(placeName(state, reasons.length))
  return null
}

/** 比べて変わった所に印を付けた英文。 */
export function marked(pieces: readonly DiffPiece[], tag: 'del' | 'ins'): (Node | string)[] {
  return pieces.map((p) => (p.changed ? h(tag, {}, p.text) : p.text))
}

/** エッセイの本文（役割の色つき）。 */
export function essayNode(paragraphs: readonly (readonly EssaySentence[])[]): HTMLElement {
  return h(
    'div',
    { class: 'tw-essay', lang: 'en' },
    ...paragraphs.map((sentences) =>
      h(
        'p',
        {},
        ...sentences.flatMap((s, i) => [
          i === 0 ? null : ' ',
          h('mark', { class: roleClass(s.role) }, s.text),
        ]),
      ),
    ),
  )
}

/** コピーする文字（パラグラフの間は空行）。 */
export const essayText = (paragraphs: readonly (readonly EssaySentence[])[]) =>
  paragraphs.map((p) => p.map((s) => s.text).join(' ')).join('\n\n')
