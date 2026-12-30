import { type Assignment, isMultiParagraph } from '../../shared/assignment.js'
import { checkOutline } from '../../shared/outline-checks.js'
import { addIdea, type IdeaToAdd } from '../../shared/outline-ideas.js'
import { outlinePrompt } from '../../shared/outline-prompts.js'
import { MARKS, ROLE_MARK } from '../../shared/outline-roles.js'
import { h, replace } from '../dom.js'
import { getLang, t } from '../i18n.js'
import { mountMap } from '../map.js'
import type { StageEditor } from '../stage-editor.js'
import { assignmentBrief } from './brief.js'

/**
 * STEP 2 アウトライン: マインドマップの上でアイデアを出しながら骨組みを作る（`outline.txt`。正は字下げのテキスト、図はその見え方）。
 * **構成の役割は、項目に自分で付ける**（P = パラグラフ / TS / S / D / CS。マップの「役割」か Alt+1〜5。番号だけ自動。
 * 役割の無い項目はメモで、構成に数えない。`docs/plans/archive/manual-outline-roles.md`）。
 * 複数のパラグラフの文章（課題のパラグラフ数が 2 以上）では、中心 = 課題のテーマ（本文には入らない。`docs/plans/archive/multi-paragraph-essay.md`）。
 *
 * 上に課題のテーマと条件の帯（アイデアの段階をなくしたので、ここで条件を見ながら考える）。
 * マップの上に、選んでいる項目に合わせた問い（この項目に書くこと・次にすること。AI なし。`src/shared/outline-prompts.ts`）。
 * 早見（役割の印と名前）の下に型のチェック（意見・理由の数・例・結論。AI なし。`src/shared/outline-checks.ts`）を出し、マップを直すたびに更新する。
 */

export interface OutlineViewOptions {
  id: string
  editor: StageEditor
  /** 手元の最新の課題（上の帯と、仮の中心の名前にテーマを使う）。 */
  assignment: Assignment
}

export interface OutlineView {
  /** AI の理由・例の候補をマップに足す（右ペインの「マップに足す」。Ctrl+Z で戻せる）。 */
  addIdea(idea: IdeaToAdd): void
  /** 片付け（段階を移る・画面を離れるときに呼ぶ）。 */
  destroy(): void
}

export function renderOutlineView(
  container: HTMLElement,
  options: OutlineViewOptions,
): OutlineView {
  const host = h('div', { class: 'map-host' })
  // 型のチェック（AI なし。マップを直すたびに更新する）
  const m = t().outline
  const lang = getLang()
  const multi = isMultiParagraph(options.assignment)
  const checks = h('ul', { class: 'outline-checks', 'aria-label': m.checks })
  const renderChecks = (text: string) =>
    replace(
      checks,
      ...checkOutline(text, lang, options.assignment.paragraphs).map((c) =>
        h(
          'li',
          { class: c.ok ? 'ok' : 'ng', title: c.ok ? '' : c.detail },
          h('b', {}, c.ok ? '✓' : '!'),
          c.label,
          c.ok ? null : h('span', {}, c.detail),
        ),
      ),
    )
  renderChecks(options.editor.text)
  // 選んでいる項目に合わせた問い（マップが選択・描き直しのたびに知らせる）
  const prompt = h('div', { class: 'outline-prompt', 'aria-live': 'polite' })
  const renderPrompt = (text: string, line: number) => {
    const p = outlinePrompt(text, line, lang, multi)
    const roles = p.generic ? m.rolesGeneric : m.roles
    // 頭に出す名前: 構成の役割・パラグラフ・メモ（仮の中心・空のマップは出さない）
    const name =
      p.mark === null
        ? null
        : p.mark === 'memo'
          ? m.memoRole
          : p.mark === 'paragraph'
            ? m.paragraphRole
            : roles[p.mark]
    prompt.className = `outline-prompt ${p.role ?? p.mark ?? 'none'}`
    replace(
      prompt,
      name === null ? null : h('b', { class: 'outline-prompt-role' }, name),
      h('span', { class: 'outline-prompt-write' }, p.write),
      p.next === null
        ? null
        : h(
            'span',
            { class: 'outline-prompt-next' },
            h('span', { class: 'outline-prompt-next-label' }, m.next),
            p.next,
          ),
    )
  }
  replace(
    container,
    h(
      'div',
      { class: 'outline-view' },
      assignmentBrief(options.id, options.assignment),
      h(
        'div',
        { class: 'outline-legend' },
        h('span', {}, h('b', {}, m.legend.intro), ` ${m.legend.how}`),
        // 1 パラグラフの課題では P は要らないので出さない
        ...MARKS.filter((mark) => multi || mark !== 'paragraph').map((mark) =>
          h(
            'span',
            {},
            h('b', {}, ROLE_MARK[mark]),
            ` ${mark === 'paragraph' ? m.paragraphRole : (multi ? m.rolesGeneric : m.roles)[mark]}`,
          ),
        ),
        h('span', {}, h('b', {}, m.legend.none), ` ${m.legend.noneText}`),
      ),
      checks,
      prompt,
      host,
    ),
  )
  const map = mountMap(host, {
    text: options.editor.text,
    title:
      options.assignment.theme !== ''
        ? options.assignment.theme
        : multi
          ? m.centerTitleMulti
          : m.centerTitle,
    centerPlaceholder: multi ? m.firstParagraphPlaceholder : m.centerPlaceholder,
    multiRoot: multi,
    onChange: (text) => {
      options.editor.update(text)
      renderChecks(text)
    },
    onSelect: ({ text, line }) => renderPrompt(text, line),
  })
  return {
    addIdea(idea) {
      map.edit((text, selected) => addIdea(text, selected, idea, multi))
    },
    destroy: () => map.destroy(),
  }
}
