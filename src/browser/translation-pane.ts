import { titleLine } from '../shared/export.js'
import type { TranslatedSentence, Translation } from '../shared/translation.js'
import { type AiCard, cardFrame, whenLabels } from './ai-pane.js'
import { readTranslation, translateParagraph } from './api.js'
import { h, replace } from './dom.js'
import { t } from './i18n.js'
import { errorText, formatDate, formatTime, working } from './ui.js'

/**
 * 編集画面の右ペインの日本語訳のカード（`docs/plans/archive/draft-translation.md`）。STEP 3 の「翻訳」のタブに出る。並べ方は `ai-pane.ts`。
 *
 * - 「日本語に訳す」を押したときだけ訳す。押したら手元の未保存を保存し終えてから、サーバが保存された下書きを読んで訳す（採点と同じ）
 * - 結果は文ごとの「英文（本文そのまま）→ 訳」。訳は直訳に近いもの（言いたいことが英語で伝わっているかを確かめるため）
 * - 訳した後に本文を直したら知らせる（もう一度訳せる）
 * - 編集画面を開いている間は 1 つを持ち続ける（段階・タブを移っても、訳している途中の状態と結果を保つ）
 */

export interface TranslationPanelOptions {
  id: string
  /** 手元の最新の下書き。 */
  draftText(): string
  /** 手元の最新のタイトル。 */
  titleText(): string
  /** 訳す前に全部の段階を保存し終える。下書きを保存できなかった・競合しているなら、理由の文を返す（訳さない）。 */
  prepare(): Promise<string | null>
}

export interface TranslationPanel {
  card: AiCard
  /** 下書きが変わったら（「本文が変わっています」・空なら押せない、を更新する）。 */
  sync(): void
}

export function createTranslationPanel(options: TranslationPanelOptions): TranslationPanel {
  const m = t().translation
  let translation: Translation | null = null
  let configured = true
  let loaded = false
  let busy = false
  let error = ''

  const button = h('button', { class: 'btn pri', type: 'button' }, m.button)
  const note = h('p', { class: 'muted ai-card-desc' })
  const message = h('p', { class: 'error ai-error' })
  const stale = h('p', { class: 'ai-stale' })
  const empty = h('p', { class: 'muted ai-sub-note' })
  const titleRow = h('div', { class: 'tr-title' })
  const result = h('ol', { class: 'tr-list' })
  const when = whenLabels()
  const card: AiCard = {
    el: cardFrame({
      title: t().ai.tools.translate,
      when: when.create('head'),
      desc: note,
      button,
      sends: m.sends,
      after: [message, stale, empty, titleRow, result],
    }),
    whenLabel: () => when.create('row'),
  }

  function sync(): void {
    const noDraft = options.draftText().trim() === ''
    button.disabled = busy || noDraft || !configured || !loaded
    replace(button, busy ? working(m.busy) : translation === null ? m.button : m.again)
    replace(
      note,
      !loaded
        ? t().loading
        : !configured
          ? t().ai.notConfigured
          : busy
            ? m.slow
            : noDraft
              ? m.noDraft
              : m.desc,
    )
    replace(message, error)
    replace(
      stale,
      translation !== null &&
        (translation.draft.trim() !== options.draftText().trim() ||
          (translation.title?.en ?? '') !== titleLine(options.titleText()))
        ? m.stale
        : '',
    )
  }

  function renderResult(): void {
    when.set(
      translation === null || translation.translatedAt === ''
        ? ''
        : `${formatDate(translation.translatedAt)} ${formatTime(translation.translatedAt)}`,
    )
    replace(empty, translation === null && loaded ? m.none : '')
    result.hidden = translation === null
    const pair = (s: TranslatedSentence) => [
      h('p', { class: 'tr-en', lang: 'en' }, s.en),
      s.ja === ''
        ? h('p', { class: 'tr-ja muted' }, m.missing)
        : h('p', { class: 'tr-ja', lang: 'ja' }, s.ja),
    ]
    const title = translation?.title ?? null
    titleRow.hidden = title === null
    replace(titleRow, ...(title === null ? [] : [h('small', {}, m.title), ...pair(title)]))
    // 複数のパラグラフの下書きは、パラグラフの頭の文に切れ目と番号を出す（古い結果には番号が無いので出さない）
    const sentences = translation?.sentences ?? []
    const multi = new Set(sentences.map((s) => s.paragraph)).size > 1
    replace(
      result,
      ...sentences.map((s, i) => {
        const starts =
          multi && s.paragraph !== undefined && s.paragraph !== sentences[i - 1]?.paragraph
        return h(
          'li',
          starts ? { class: 'tr-para-start' } : {},
          starts ? h('small', { class: 'tr-para' }, m.paragraph(s.paragraph ?? 0)) : null,
          ...pair(s),
        )
      }),
    )
  }

  button.addEventListener('click', async () => {
    if (busy) return
    busy = true
    error = ''
    sync()
    try {
      const reason = await options.prepare()
      if (reason !== null) {
        error = reason
      } else {
        translation = await translateParagraph(options.id)
        renderResult()
      }
    } catch (e) {
      error = m.failed(errorText(e))
    } finally {
      busy = false
      sync()
    }
  })

  readTranslation(options.id).then(
    (state) => {
      translation = state.translation
      configured = state.aiConfigured
      loaded = true
      renderResult()
      sync()
    },
    (e: unknown) => {
      loaded = true
      error = m.loadFailed(errorText(e))
      renderResult()
      sync()
    },
  )

  renderResult()
  sync()
  return { card, sync }
}
