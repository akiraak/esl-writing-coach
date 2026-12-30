import {
  contentsOf,
  type EssaySentence,
  type HandBox,
  type HandCard,
  type HouseCard,
  type HousePart,
  type HouseState,
  placesFor,
  RESIDENT_INFO,
  type Resident,
  reasonsOf,
  SIZE_RULE,
  termOf,
} from '../../shared/house.js'
import type { Role } from '../../shared/outline-roles.js'
import type { DiffPiece } from '../../shared/word-diff.js'
import { h } from '../dom.js'
import { getLang, t } from '../i18n.js'
import { person } from './town-art.js'

/** 街と家の画面で共用する小さな部品（`town.ts`・`house.ts`）。 */

export const face = (resident: Resident) => h('span', { class: 'tw-face' }, person(resident))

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
    row(reason, placeName(state, i), termOf('why', state.size, i), one ? 1 : 0),
    ...contentsOf(state, reason.id).map((p) =>
      row(p, m.parts[p.card], termOf(p.card, state.size, i), depthOf(p) + (one ? 2 : 1)),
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

/** 質問カードの札（役割・新しくできるもの・入る所）。 */
export interface CardLabel {
  term: string
  /** 答えると新しくできるもの（パラグラフ・理由。できないなら空）。 */
  fresh: string
  /** 部屋・コーナー・反対の声。 */
  place: string
  /** 続きになる家具（無ければ空）。 */
  under: string
}

export function cardLabel(state: HouseState, { question, reason, under }: HandCard): CardLabel {
  const m = t().town
  const { card } = question
  const newReason = state.size === 'one' ? m.newReason : m.newParagraph
  return {
    term: termOf(card, state.size, reason),
    fresh: card === 'but' ? m.newParagraph : card === 'why' ? newReason : '',
    place: reason === null ? m.otherSide : placeName(state, reason),
    under: under === null ? '' : `› ${m.parts[under.card]}`,
  }
}

/** もうあるパラグラフの箱の名前（部屋 1・反対の声）。 */
export function boxName(state: HouseState, { head, cards }: HandBox): string {
  const m = t().town
  if (head?.card === 'room') return m.parts.room
  const reason = cards[0]?.reason ?? null
  return reason === null ? m.otherSide : placeName(state, reason)
}

/** 役割の札。 */
export const termTag = (term: string) =>
  term === '' ? null : h('span', { class: 'tw-term' }, term)
/** 「新しいパラグラフ」などの札。 */
export const freshTag = (text: string) =>
  text === '' ? null : h('span', { class: 'tw-fresh' }, text)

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
