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

/** 保存順で受け取り、最初の通りには最近の家を並べる。 */
export function streetsOf(houses: readonly House[]) {
  const waiting = houses.filter(isWaiting).slice(0, WAITING_SHOWN)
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
