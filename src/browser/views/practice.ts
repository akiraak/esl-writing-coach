import type { Role } from '../../shared/outline-roles.js'
import {
  guideOf,
  MAX_PRACTICE_TEXT,
  needsStock,
  nextPractice,
  type PracticeEntry,
  type PracticePart,
  type PracticeTurn,
  partsOf,
} from '../../shared/practice.js'
import { routeHash } from '../../shared/route.js'
import { type DiffPiece, diffWords } from '../../shared/word-diff.js'
import {
  type PracticeState,
  readPractice,
  sendPractice,
  skipPractice,
  stockPractice,
} from '../api.js'
import { h, replace } from '../dom.js'
import { t } from '../i18n.js'
import { ROLE_KEY } from '../role-list.js'
import { errorBox, errorText, formatDate, header } from '../ui.js'
import { STATIC_VIEW, type View } from '../view.js'

/**
 * 練習: topic sentence にサポートを書き、detail・結論まで 1 文ずつ進める（`docs/plans/archive/support-practice.md`）。
 *
 * - `#/practice` = まだ書いていないお題、`#/practice/<番号>` = 書いたもの。どちらも同じ形で、下に今までに書いたものを並べる
 * - 「書けた」を押したら保存して AI の返事をもらう。押す前の書きかけはブラウザに覚える
 * - お題が少なくなったら、次をまとめて裏で作っておく（`needsStock`）
 */

const entryHash = (id: number) => routeHash({ name: 'practice-entry', id })

/** 前の形の練習（`esl-writing.practice.`・`esl-writing.writing.`）の書きかけと混ざらないよう、別の名前にする。 */
const draftKey = (id: number) => `esl-writing.topic.${id}`

function loadDraft(id: number): string | null {
  try {
    return localStorage.getItem(draftKey(id))
  } catch {
    return null
  }
}

/** 書きかけを覚える（null なら消す）。 */
function storeDraft(id: number, text: string | null): void {
  try {
    if (text === null) localStorage.removeItem(draftKey(id))
    else localStorage.setItem(draftKey(id), text)
  } catch {
    // 覚えられなくても、この画面を開いている間は書ける
  }
}

/** パラグラフの 1 文（役割の名前と色つき）。 */
function sentence(role: Role, label: string, en: string, ja = ''): HTMLElement {
  return h(
    'div',
    { class: `pr-sentence p-${ROLE_KEY[role]}` },
    h('span', { class: `pr-role c-${ROLE_KEY[role]}`, lang: 'en' }, label),
    h(
      'p',
      {},
      h('span', { lang: 'en' }, en),
      ja === '' ? null : h('small', { class: 'muted', lang: 'ja' }, ja),
    ),
  )
}

/** 比べて変わった所に印を付けた英文。 */
function marked(pieces: readonly DiffPiece[], tag: 'del' | 'ins'): (Node | string)[] {
  return pieces.map((p) => (p.changed ? h(tag, {}, p.text) : p.text))
}

const PART_LABEL: Readonly<Record<PracticePart['role'], string>> = {
  reason: 'Support',
  example: 'Detail',
  conclusion: 'Conclusion',
}

/** 書いた文と直した文の比較と、AI の返事。直した文が無ければ（ヒントだけのとき）書いた文だけを出す。 */
function replyCard(turn: PracticeTurn): HTMLElement {
  const m = t().practice
  const diff = diffWords(
    turn.text,
    turn.parts.map((p) => p.text),
  )
  const fixed = turn.parts.length > 0
  return h(
    'div',
    { class: 'pr-result' },
    h('h3', {}, m.wrote),
    h('p', { class: 'pr-en', lang: 'en' }, ...(fixed ? marked(diff.before, 'del') : [turn.text])),
    fixed ? h('h3', {}, m.corrected) : null,
    ...turn.parts.map((p, i) =>
      h(
        'p',
        { class: 'pr-en', lang: 'en' },
        h('span', { class: `pr-tag c-${ROLE_KEY[p.role]}` }, PART_LABEL[p.role]),
        ...marked(diff.after[i] ?? [], 'ins'),
      ),
    ),
    h('p', { class: 'pr-comment', lang: 'ja' }, turn.comment),
    turn.tips.length === 0 ? null : h('h3', {}, m.tips),
    turn.tips.length === 0
      ? null
      : h('ul', { lang: 'ja' }, ...turn.tips.map((tip) => h('li', {}, tip))),
  )
}

/** `id` が null なら、まだ書いていないお題を出す。 */
export function renderPractice(app: HTMLElement, id: number | null): View {
  const m = t().practice
  let alive = true
  const work = h('section', {}, h('p', { class: 'muted' }, t().loading))
  const past = h('section', { class: 'rv-section' })
  replace(
    app,
    header([h('span', { class: 'crumb' }, '／ ', h('b', {}, t().header.practice))]),
    h('main', { class: 'gpage' }, h('div', { class: 'pr-wrap' }, work, past)),
  )

  function drawPast(entries: readonly PracticeEntry[], current: number | null): void {
    const written = entries
      .filter((e) => e.writtenAt !== null && e.id !== current)
      .toSorted((a, b) => (b.writtenAt ?? '').localeCompare(a.writtenAt ?? ''))
    past.hidden = written.length === 0
    replace(
      past,
      h('h2', {}, m.history),
      h(
        'ul',
        { class: 'pr-history' },
        ...written.map((e) =>
          h(
            'li',
            {},
            h(
              'a',
              { href: entryHash(e.id), lang: 'en' },
              h('b', {}, e.topic),
              h(
                'span',
                {},
                [...partsOf(e.turns).map((p) => p.text), e.text ?? ''].join(' ').trim(),
              ),
            ),
            h('small', { class: 'muted' }, formatDate(e.writtenAt ?? e.createdAt)),
          ),
        ),
      ),
    )
  }

  /** まだ書いていないお題を出す。無ければ作るのを待つ。 */
  async function showNext(): Promise<void> {
    try {
      let state = await readPractice()
      if (!alive) return
      drawPast(state.entries, null)
      if (nextPractice(state.entries) === null) {
        if (!state.aiConfigured) {
          replace(work, h('p', { class: 'muted' }, m.noAi))
          return
        }
        replace(work, h('p', { class: 'muted' }, m.creating))
        state = await stockPractice()
        if (!alive) return
      }
      const entry = nextPractice(state.entries)
      if (entry === null) throw new Error(m.noPrompt)
      drawEntry(entry, state)
      // 次のお題で待たないように作っておく。失敗しても、お題が無くなったときにもう一度作る
      if (state.aiConfigured && needsStock(state.entries)) stockPractice().catch(() => {})
    } catch (e) {
      if (!alive) return
      const retry = h('button', { class: 'btn', type: 'button' }, m.retry)
      retry.addEventListener('click', () => {
        replace(work, h('p', { class: 'muted' }, t().loading))
        void showNext()
      })
      replace(work, h('p', { class: 'error' }, m.createFailed(errorText(e))), retry)
    }
  }

  function drawEntry(initial: PracticeEntry, { aiConfigured }: PracticeState): void {
    let entry = initial
    let busy: 'send' | 'skip' | null = null
    let error = ''

    const input = h('textarea', {
      class: 'pr-input',
      lang: 'en',
      rows: 4,
      maxlength: MAX_PRACTICE_TEXT,
      spellcheck: 'false',
      'aria-label': m.input,
    })
    input.value = loadDraft(entry.id) ?? entry.text ?? ''
    const send = h('button', { class: 'btn pri', type: 'button' })
    const next = h('button', { class: 'btn', type: 'button' })
    const message = h('p', { class: 'error pr-message' })
    const paragraph = h('div', { class: 'pr-paragraph' })
    const replies = h('div', {})
    const guide = h('div', { class: 'pr-guide' })
    const hint = h('small', { class: 'muted' }, aiConfigured ? m.free : t().ai.notConfigured)
    const text = () => input.value.trim()

    function sync(): void {
      send.disabled = busy !== null || text() === ''
      next.disabled = busy !== null
      // 返事を待つ間に書き換えると、どの文への返事か分からなくなる
      input.readOnly = busy !== null
      replace(send, busy === 'send' ? m.sending : m.send)
      replace(next, entry.writtenAt === null ? m.skip : m.next)
      replace(message, error)
    }

    /** ここまでのパラグラフ・返事・次にすること。 */
    function drawProgress(): void {
      const parts = partsOf(entry.turns)
      let supports = 0
      replace(
        paragraph,
        sentence('topic', 'Topic sentence', entry.topic, entry.ja),
        ...parts.map((p) => {
          if (p.role === 'reason') supports += 1
          const label = p.role === 'reason' ? `Support ${supports}` : PART_LABEL[p.role]
          return sentence(p.role, label, p.text)
        }),
      )
      const last = entry.turns.at(-1)
      const earlier = entry.turns.slice(0, -1)
      replace(
        replies,
        earlier.length === 0
          ? null
          : h(
              'details',
              { class: 'pr-earlier' },
              h('summary', {}, m.earlier(earlier.length)),
              ...earlier.map(replyCard),
            ),
        last === undefined ? null : replyCard(last),
      )
      const g = guideOf(entry, parts)
      replace(
        guide,
        ...(g === null
          ? [h('h2', {}, m.finished)]
          : [
              h('h2', { lang: 'en' }, g.instruction),
              h('p', { lang: 'ja' }, g.ja),
              h('small', { class: 'muted' }, m.starter(g.starter)),
            ]),
      )
      for (const el of [input, send, hint]) el.hidden = g === null
    }

    async function submit(): Promise<void> {
      if (send.disabled) return
      const sent = text()
      const turns = entry.turns.length
      busy = 'send'
      error = ''
      sync()
      try {
        entry = await sendPractice(entry.id, sent)
      } catch (e) {
        // 返事をもらえなくても、書いたものは保存できていることが多い。確かめてから知らせる
        const saved = await readPractice().then(
          (s) => s.entries.find((x) => x.id === entry.id),
          () => undefined,
        )
        if (saved !== undefined) entry = saved
        error = entry.text === sent ? m.savedOnly(errorText(e)) : m.failed(errorText(e))
      }
      const replied = entry.turns.length > turns && entry.turns.at(-1)?.text === sent
      if (replied || entry.text === sent) storeDraft(entry.id, null)
      if (!alive) return
      busy = null
      // 読み直しても・表示の言語を切り替えても、この続きが出るようにする（hashchange は起きない）
      if (entry.writtenAt !== null) history.replaceState(null, '', entryHash(entry.id))
      // 文にできなかったときは、直して送れるように残す
      if (replied && entry.turns.at(-1)?.parts.length !== 0) input.value = ''
      drawProgress()
      sync()
      if (replied) {
        input.focus({ preventScroll: true })
        paragraph.scrollIntoView({ block: 'start' })
      }
    }

    input.addEventListener('input', () => {
      storeDraft(entry.id, text() === (entry.text ?? '') ? null : input.value)
      sync()
    })
    input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.isComposing) return
      event.preventDefault()
      void submit()
    })
    send.addEventListener('click', () => void submit())
    next.addEventListener('click', async () => {
      if (entry.writtenAt !== null) {
        location.hash = routeHash({ name: 'practice' })
        return
      }
      if (text() !== '' && !window.confirm(m.skipConfirm)) return
      busy = 'skip'
      error = ''
      sync()
      try {
        await skipPractice(entry.id)
      } catch (e) {
        busy = null
        error = m.failed(errorText(e))
        sync()
        return
      }
      storeDraft(entry.id, null)
      if (alive) await showNext()
    })

    drawProgress()
    sync()
    replace(
      work,
      paragraph,
      replies,
      guide,
      input,
      h('div', { class: 'pr-actions' }, hint, h('span', { class: 'sp' }), next, send),
      message,
    )
    input.focus()
  }

  if (id === null) void showNext()
  else {
    readPractice().then(
      (state) => {
        if (!alive) return
        drawPast(state.entries, id)
        const entry = state.entries.find((e) => e.id === id)
        if (entry === undefined) {
          replace(work, h('p', {}, m.missing), h('a', { href: '#/practice' }, m.toPractice))
        } else drawEntry(entry, state)
      },
      (e: unknown) => replace(work, errorBox(e)),
    )
  }
  return {
    ...STATIC_VIEW,
    dispose() {
      alive = false
    },
  }
}
