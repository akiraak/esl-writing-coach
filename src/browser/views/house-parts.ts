import {
  contentsOf,
  type EssaySentence,
  type HandCard,
  type HouseCard,
  type HousePart,
  type HouseState,
  nextNeeded,
  type Place,
  partSlot,
  placeOf,
  RESIDENT_INFO,
  type Resident,
  reasonsOf,
  roomTerms,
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
  /** 家の部分の名前（部屋・コーナーは札が名前なので空）。 */
  label: string
  /** 授業の呼び方（Thesis・TS1・S1・D1・CS。無ければ空）。 */
  term: string
  depth: number
}

/** 設計図の行（家の並びのとおり。つながりは字下げで示す）。 */
export function planRows(state: HouseState): PlanRow[] {
  const m = t().town
  const one = state.size === 'one'
  const row = (part: HousePart, label: string, depth = 0): PlanRow => ({
    part,
    label,
    term: termOf(state, partSlot(part), part.id),
    depth,
  })
  const pick = (card: HouseCard, depth = 0) =>
    state.parts.filter((p) => p.card === card).map((p) => row(p, m.parts[card], depth))
  const depthOf = (part: HousePart): number => {
    const parent = state.parts.find((p) => p.id === part.parent)
    return parent === undefined || parent.card === 'why' ? 0 : 1 + depthOf(parent)
  }
  // 部屋（コーナー）は、札（TS1・S1）を名前にする
  const rooms = reasonsOf(state).flatMap((reason) => [
    row(reason, '', one ? 1 : 0),
    ...contentsOf(state, reason.id).map((p) => row(p, m.parts[p.card], depthOf(p) + (one ? 2 : 1))),
  ])
  return [
    ...pick('opinion'),
    ...pick('hook'),
    ...pick('thesis'),
    ...pick('room'),
    ...rooms,
    ...pick('but'),
    ...pick('answer', 1),
    ...pick('conclusion'),
  ]
}

/** 理由の置き場を表す札（部屋は TS1、コーナーは S1）。 */
export const placeTerm = (state: HouseState, index: number): string =>
  roomTerms(state, index)[0]?.term ?? ''

/** 家の絵で使う、理由の置き場の名前（部屋 1・コーナー 1）。 */
export function placeName(state: HouseState, index: number): string {
  const m = t().town
  return state.size === 'one' ? m.corner(index + 1) : m.room(index + 1)
}

/** 質問カードの札（役割・新しくできるもの・続きになる文）。 */
export interface CardLabel {
  term: string
  /** 答えると新しくできるもの（パラグラフ・理由。できないなら空）。 */
  fresh: string
  /** 続きになる文（無ければ空）。 */
  under: string
}

export function cardLabel(state: HouseState, { question, under }: HandCard): CardLabel {
  const m = t().town
  const { card } = question
  const newReason = state.size === 'one' ? m.newReason : m.newParagraph
  const parent = under === null ? '' : termOf(state, partSlot(under), under.id)
  return {
    term: termOf(state, question),
    fresh: card === 'but' ? m.newParagraph : card === 'why' ? newReason : '',
    under: under === null ? '' : `› ${state.size === 'one' ? m.parts[under.card] : parent}`,
  }
}

/** 役割の札。 */
export const termTag = (term: string) =>
  term === '' ? null : h('span', { class: 'tw-term' }, term)
/** 「新しいパラグラフ」などの札。 */
export const freshTag = (text: string) =>
  text === '' ? null : h('span', { class: 'tw-fresh' }, text)

/** 仕上げに進むのに足りないもの（無ければ null）。選んでいる部屋の分を先に出す。 */
export function todoText(state: HouseState, chosen: Place | null): string | null {
  const m = t().town
  // ワンルームの S2・D2 と、部屋の TS2 は、それだけで場所が分かる
  const fill = (index: number, term: string) => {
    const place = placeTerm(state, index)
    return m.todo(state.size === 'one' || term === place ? term : m.todoFill(place, term))
  }
  if (typeof chosen === 'number') {
    const here = roomTerms(state, chosen).find((x) => !x.done)
    if (here !== undefined) return fill(chosen, here.term)
  }
  const slot = nextNeeded(state)
  if (slot === null) return null
  const place = placeOf(state, slot)
  return typeof place === 'number' ? fill(place, termOf(state, slot)) : m.todo(m.todoAnswer)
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
