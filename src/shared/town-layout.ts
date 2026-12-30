import {
  contentsOf,
  type House,
  type HouseState,
  isWaiting,
  reasonsOf,
  SIZE_RULE,
} from './house.js'

export const WAITING_SHOWN = 3
export const LOTS_PER_STREET = 5

/**
 * 広場に出す 3 人。前から居る人（`seated` = 左からの家の番号）は場所を動かさず、
 * 帰った人の場所に次の人を入れる。足りなければ左に詰める。
 */
function seatsOf(houses: readonly House[], seated: readonly number[]): House[] {
  const waiting = houses.filter(isWaiting)
  const stay = seated.map((id) => waiting.find((house) => house.id === id))
  const next = waiting.filter((house) => !seated.includes(house.id))
  return Array.from({ length: WAITING_SHOWN }, (_, i) => stay[i] ?? next.shift()).filter(
    (house) => house !== undefined,
  )
}

/** 保存順で受け取り、最初の通りには最近の家を並べる。`seated` は今、広場に出ている人。 */
export function streetsOf(houses: readonly House[], seated: readonly number[] = []) {
  const waiting = seatsOf(houses, seated)
  const started = houses.filter((house) => !isWaiting(house))
  const streets: House[][] = []
  for (let end = started.length; end > 0; end -= LOTS_PER_STREET) {
    streets.push(started.slice(Math.max(0, end - LOTS_PER_STREET), end))
  }
  return {
    waiting,
    streets,
    completed: started.filter((house) => house.finishedAt !== null).length,
  }
}

/** 断面の左から順に。ワンルームだけは必要になったときに 3 つ目のコーナーを作る。 */
export function roomsOf(state: HouseState) {
  const size = state.size ?? 'two'
  const reasons = reasonsOf(state)
  const count = size === 'one' ? Math.max(SIZE_RULE.one.min, reasons.length) : SIZE_RULE[size].max
  return Array.from({ length: count }, (_, i) => {
    const reason = reasons[i]
    const items = reason ? contentsOf(state, reason.id) : []
    return { reason, items, light: items.find((item) => item.card === 'so') }
  })
}
