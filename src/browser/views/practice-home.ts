import {
  givenParts,
  isPracticeMode,
  MODE_INTRO,
  nextStep,
  PRACTICE_MODES,
  type PracticeEntry,
  type PracticeMode,
  partsOf,
  showsTopic,
  writtenPractice,
} from '../../shared/practice.js'
import { routeHash } from '../../shared/route.js'
import { readPractice } from '../api.js'
import { h, replace } from '../dom.js'
import { t } from '../i18n.js'
import { ROLE_KEY } from '../role-list.js'
import { errorBox, formatDate, formatTime, header } from '../ui.js'
import { STATIC_VIEW, type View } from '../view.js'
import { guideNodes, modeLabel } from './practice.js'

/**
 * 練習の入口（`#/practice`。`docs/plans/archive/practice-home.md`）: 上で種類を選んで始め、下に練習したものを並べる。
 */

/** 練習したもの 1 つ。押すと、比較と返事・続きを書く画面へ。 */
function card(entry: PracticeEntry): HTMLElement {
  const m = t().practice
  const parts = partsOf(entry.turns)
  // 返事がまだ無い文。直した英文が 1 つも無ければ、書いた文をそのまま出す
  const raw = entry.text ?? (parts.length === 0 ? (entry.turns.at(-1)?.text ?? '') : '')
  const { pair } = entry
  const given = (pair?.second ?? givenParts(entry.given, entry.mode).map((p) => p.text)).map(
    (text) => `${text} `,
  )
  // topic sentence を書く練習では、書いた文がパラグラフの頭に来る
  const mineFirst = entry.mode === 'topic' || entry.mode === 'second'
  const mine = [
    ...parts.flatMap((p) => [h('span', { class: `c-${ROLE_KEY[p.role]}` }, p.text), ' ']),
    raw,
  ]
  const status = nextStep(parts, entry.mode) === null ? m.done : m.inProgress
  const at = entry.writtenAt ?? entry.createdAt
  return h(
    'li',
    {},
    h(
      'a',
      { href: routeHash({ name: 'practice-entry', id: entry.id }) },
      // topic sentence を書く練習では、お題の文は見せない（書いたものを頭に置く）
      showsTopic(entry.mode) ? h('h2', { lang: 'en' }, entry.topic) : null,
      showsTopic(entry.mode) ? h('small', { class: 'muted', lang: 'ja' }, entry.ja) : null,
      pair === null ? null : h('p', { class: 'muted', lang: 'en' }, pair.first.join(' ')),
      h('p', { lang: 'en' }, ...(mineFirst ? [...mine, ' ', ...given] : [...given, ...mine])),
      h(
        'small',
        { class: 'muted' },
        `${formatDate(at)} ${formatTime(at)} · ${modeLabel(entry.mode)} · ${status}`,
      ),
    ),
  )
}

const MODE_KEY = 'esl-writing.practice-mode'

/** 前に選んだ種類（無ければパラグラフ全体）。 */
function loadMode(): PracticeMode {
  try {
    const value = localStorage.getItem(MODE_KEY)
    return isPracticeMode(value) ? value : 'whole'
  } catch {
    return 'whole'
  }
}

function storeMode(mode: PracticeMode): void {
  try {
    localStorage.setItem(MODE_KEY, mode)
  } catch {
    // 覚えられなくても選べる
  }
}

/** 種類を選ぶ所・説明・開始ボタン。選んだだけでは始まらない（AI も呼ばない）。 */
function starter(): HTMLElement {
  const m = t().practice
  let mode = loadMode()
  const guide = h('div', { class: 'pr-guide' })
  const start = h('a', { class: 'btn pri' }, m.start)
  const buttons = PRACTICE_MODES.map((x) => {
    const button = h('button', { type: 'button' }, modeLabel(x))
    button.addEventListener('click', () => {
      mode = x
      storeMode(x)
      sync()
    })
    return button
  })
  function sync(): void {
    for (const [i, button] of buttons.entries()) {
      const on = PRACTICE_MODES[i] === mode
      button.className = on ? 'on' : ''
      button.setAttribute('aria-pressed', String(on))
    }
    replace(guide, ...guideNodes(MODE_INTRO[mode]))
    start.href = routeHash({ name: 'practice', mode })
  }
  sync()
  return h(
    'section',
    {},
    h('h1', {}, m.create),
    h('div', { class: 'pr-modes', role: 'group', 'aria-label': m.modes }, ...buttons),
    h('div', { class: 'pr-start' }, guide, h('div', { class: 'pr-actions' }, start)),
  )
}

export function renderPracticeHome(app: HTMLElement): View {
  const m = t().practice
  const body = h('div', {}, h('p', { class: 'muted' }, t().loading))
  replace(
    app,
    header([h('span', { class: 'crumb' }, '／ ', h('b', {}, t().header.practice))]),
    h(
      'main',
      { class: 'gpage' },
      h(
        'div',
        { class: 'pr-wrap pr-home' },
        starter(),
        h('section', {}, h('h1', {}, m.history), body),
      ),
    ),
  )
  readPractice().then(
    ({ entries }) => {
      const written = writtenPractice(entries)
      replace(
        body,
        written.length === 0
          ? h('p', { class: 'muted' }, m.historyEmpty)
          : h('ul', { class: 'pr-history' }, ...written.map(card)),
      )
    },
    (e: unknown) => replace(body, errorBox(e)),
  )
  return STATIC_VIEW
}
