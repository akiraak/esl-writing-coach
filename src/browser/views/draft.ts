import { type Assignment, type CountRange, isMultiParagraph } from '../../shared/assignment.js'
import { countParagraphs, countSentences, countWords, hasJapanese } from '../../shared/counting.js'
import type { CountKind } from '../../shared/i18n/ja.js'
import { phraseToInsert } from '../../shared/insert.js'
import { meterOf } from '../../shared/meter.js'
import { readOutline } from '../../shared/outline-roles.js'
import { routeHash } from '../../shared/route.js'
import { MAX_TITLE_LENGTH } from '../../shared/types.js'
import { h, replace } from '../dom.js'
import { getLang, t } from '../i18n.js'
import { setPhraseTarget } from '../phrase-target.js'
import { readingNodes } from '../role-list.js'
import type { StageEditor } from '../stage-editor.js'
import { assignmentBrief } from './brief.js'

/**
 * STEP 3 下書き・推敲（`draft.txt`。英語のみ）。モックの編集画面（`decided.html`）。
 *
 * - 上: 語数・文数のメーター（課題の指定の幅を帯で示す）と課題の帯。日本語が混じっていれば注意。
 *   課題にパラグラフ数の指定があれば、パラグラフ数のメーターも並べる（パラグラフは空行で区切る。`docs/plans/archive/multi-paragraph-essay.md`）
 * - タイトルの欄（1 行。下書きの本文とは別の項目で、語数・文数には数えない。`docs/plans/archive/draft-title.md`）
 * - 下: 本文の欄と、右にアウトラインを構成の役割の色で並べたリスト（見るだけ。役割は `outline-roles.ts`）と「書き出し →」
 * - 本文の欄とアウトラインのリストの境のつまみを押すと、リストを右に閉じて本文の欄を広げられる（もう一度押すと開く。
 *   開閉はブラウザに覚える。`docs/plans/archive/draft-outline-toggle.md`・`boundary-handles.md`）。
 *   閉じている間、右の列の「書き出し →」は出さない（ヘッダの「書き出し」がある）
 * - 本文の欄は画面の下いっぱいまで使い、紙のノートのような横罫を背景に敷く（`docs/plans/archive/draft-paper.md`）
 */

export interface DraftViewOptions {
  id: string
  editor: StageEditor
  /** タイトル（下書きの本文とは別に保存する 1 行）。 */
  title: StageEditor
  assignment: Assignment
  /** 手元の最新のアウトライン（字下げのテキスト）。 */
  outline: string
  /** 「書き出し →」（右の列のアウトラインのリストの下に置く。本文の欄を画面の下いっぱいに使うため）。 */
  exportButton(): HTMLElement
}

function meterBox(kind: CountKind, range: CountRange) {
  const lang = getLang()
  const count = h('b')
  const unit = h('span')
  const need = h('span', { class: 'need' })
  const fill = h('div', { class: 'fill' })
  const band = h('div', { class: 'band' })
  const bar = h('div', { class: 'bar' }, band, fill)
  const box = h(
    'div',
    { class: 'meter' },
    h('div', { class: 'lab' }, h('span', {}, count, unit), need),
    bar,
  )
  // 目盛り（指定の下限・上限）は指定が変わらないので最初に置く
  const first = meterOf(0, range, kind, lang)
  for (const tick of first.ticks) {
    const el = h('span', { class: 'tick' }, String(tick.value))
    bar.append(el)
  }
  return {
    box,
    update(n: number) {
      const meter = meterOf(n, range, kind, lang)
      replace(count, String(n))
      replace(unit, t().counts.unit(n, kind))
      replace(need, meter.message)
      need.className = `need ${meter.status}`
      bar.hidden = meter.band === null
      fill.className = `fill ${meter.status}`
      fill.style.width = `${meter.fill}%`
      if (meter.band !== null) {
        band.style.left = `${meter.band.from}%`
        band.style.width = `${meter.band.to - meter.band.from}%`
      }
      // 目盛りは数が最大を超えると位置が動く
      const ticks = bar.querySelectorAll<HTMLElement>('.tick')
      meter.ticks.forEach((tick, i) => {
        const el = ticks[i]
        if (el !== undefined) el.style.left = `${tick.at}%`
      })
    },
  }
}

const OUTLINE_KEY = 'esl-writing.draft-outline'

/** アウトラインのリストを閉じているか（覚えていなければ開いている）。 */
function loadOutlineClosed(): boolean {
  try {
    return localStorage.getItem(OUTLINE_KEY) === 'closed'
  } catch {
    return false
  }
}

function saveOutlineClosed(closed: boolean): void {
  try {
    if (closed) localStorage.setItem(OUTLINE_KEY, 'closed')
    else localStorage.removeItem(OUTLINE_KEY)
  } catch {
    // 覚えられなくても開閉はできる
  }
}

function outlineList(id: string, outline: string, multi: boolean): HTMLElement {
  const reading = readOutline(outline, multi)
  // 並べるのは役割を付けた項目だけ。アウトラインはあっても役割が 1 つも無ければ、その旨を出す
  const body =
    reading.paragraphs.length === 0 && reading.items.length === 0
      ? [
          h(
            'p',
            { class: 'muted' },
            outline.trim() === '' ? t().draft.noOutline : t().draft.noRoles,
          ),
          h('a', { href: routeHash({ name: 'edit', id, stage: 'outline' }) }, t().draft.toOutline),
        ]
      : readingNodes(reading)
  return h(
    'aside',
    { class: 'struct', 'aria-label': t().draft.outlineLabel },
    h('h4', {}, t().draft.outline, h('span', {}, t().draft.readOnly)),
    ...body,
  )
}

/** 本文の欄のカーソルの位置に表現を入れる（選んでいる文字があれば置き換え）。元に戻せるよう insertText で入れる。 */
function insertAtCursor(paper: HTMLTextAreaElement, phrase: string): void {
  const { selectionStart: start, selectionEnd: end, value } = paper
  const text = phraseToInsert(value, start, end, phrase)
  paper.focus()
  // execCommand は古い API だが、ブラウザの「元に戻す」に乗る唯一の方法。使えなければ setRangeText
  const done = document.execCommand('insertText', false, text)
  if (!done) {
    paper.setRangeText(text, start, end, 'end')
    paper.dispatchEvent(new Event('input', { bubbles: true }))
  }
}

/**
 * 罫線をスクロールに追従させる（Firefox 向け。daily-note の `followRules` と同じ）。Firefox は textarea の背景に
 * `background-attachment: local` を効かせないので、CSS（`@supports` で Firefox だけ）がこの 2 つで背景を動かす。
 * ほかのブラウザでは CSS が使わないので、値を置くだけで見た目は変わらない。片付けの関数を返す。
 */
function followRules(paper: HTMLTextAreaElement): () => void {
  const update = () => {
    const style = getComputedStyle(paper)
    const top = Number.parseFloat(style.paddingTop) || 0
    const row = Number.parseFloat(style.lineHeight) || 0
    paper.style.setProperty('--rule-scroll', String(paper.scrollTop))
    // 模様の高さ = 本文の頭から下の余白の下端まで + 1 行（端は clip に切らせる）
    paper.style.setProperty('--rule-h', `${paper.scrollHeight - top + row}px`)
  }
  paper.addEventListener('scroll', update)
  paper.addEventListener('input', update)
  const observer = new ResizeObserver(update)
  observer.observe(paper)
  return () => {
    paper.removeEventListener('scroll', update)
    paper.removeEventListener('input', update)
    observer.disconnect()
  }
}

/** 描いて、片付けの関数を返す（表現集から入れる先の登録と、罫線の追従を外す）。 */
export function renderDraftView(container: HTMLElement, options: DraftViewOptions): () => void {
  const { assignment } = options
  const words = meterBox('words', assignment.words)
  const sentences = meterBox('sentences', assignment.sentences)
  // パラグラフ数のメーターは、課題に指定があるときだけ
  const { paragraphs: wanted } = assignment
  const paragraphs =
    wanted.min === null && wanted.max === null ? null : meterBox('paragraphs', wanted)
  const multi = isMultiParagraph(assignment)
  const warn = h('p', { class: 'draft-warn' })

  // 語数・文数は本文だけ（タイトルは数えない）。日本語の注意はタイトルも見る
  const refresh = () => {
    const text = paper.value
    words.update(countWords(text))
    sentences.update(countSentences(text))
    paragraphs?.update(countParagraphs(text))
    replace(
      warn,
      hasJapanese(text)
        ? t().draft.japaneseInBody
        : hasJapanese(titleInput.value)
          ? t().draft.japaneseInTitle
          : '',
    )
  }

  const titleInput = h('input', {
    class: 'draft-title',
    type: 'text',
    lang: 'en',
    maxlength: MAX_TITLE_LENGTH,
    placeholder: 'Title',
    'aria-label': t().draft.titleLabel,
    title: t().draft.titleTip,
    oninput: () => {
      refresh()
      options.title.update(titleInput.value)
    },
  })
  titleInput.value = options.title.text

  const paper = h('textarea', {
    class: 'paper',
    lang: 'en',
    // 複数のパラグラフの文章は opinion とは限らないので、書き出しの例ではなく区切り方を出す
    placeholder: multi ? t().draft.multiPlaceholder : 'In my opinion, …',
    'aria-label': t().draft.bodyLabel,
    oninput: () => {
      refresh()
      options.editor.update(paper.value)
    },
  })
  paper.value = options.editor.text
  refresh()
  // 右ペインの表現集から、カーソルの位置に入れられるようにする
  const unregister = setPhraseTarget((phrase) => insertAtCursor(paper, phrase))

  /** アウトラインのリストを右に閉じる・開く（閉じると本文の欄が広がる）。 */
  const setClosed = (closed: boolean) => {
    work.classList.toggle('side-closed', closed)
    saveOutlineClosed(closed)
    const label = closed ? t().draft.openOutline : t().draft.closeOutline
    handle.title = label
    handle.setAttribute('aria-label', label)
    handle.setAttribute('aria-expanded', closed ? 'false' : 'true')
    replace(handle, closed ? '‹' : '›')
  }
  /** 本文の欄とアウトラインのリストの境のつまみ。 */
  const handle = h('button', {
    class: 'side-handle',
    type: 'button',
    onclick: () => setClosed(!work.classList.contains('side-closed')),
  })
  const work = h(
    'div',
    { class: 'work' },
    h('div', { class: 'work-main' }, titleInput, paper),
    handle,
    h(
      'div',
      { class: 'work-side' },
      outlineList(options.id, options.outline, multi),
      options.exportButton(),
    ),
  )
  setClosed(loadOutlineClosed())

  replace(
    container,
    h(
      'div',
      { class: 'draft' },
      h(
        'div',
        { class: paragraphs === null ? 'meters' : 'meters three' },
        words.box,
        sentences.box,
        paragraphs?.box ?? null,
      ),
      warn,
      assignmentBrief(options.id, assignment),
      work,
    ),
  )
  const stopRules = followRules(paper)
  return () => {
    unregister()
    stopRules()
  }
}
