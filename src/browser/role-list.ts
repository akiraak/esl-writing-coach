import {
  type OutlineReading,
  type Role,
  type RoleItem,
  usesClassTerms,
} from '../shared/outline-roles.js'
import { h } from './dom.js'

/**
 * アウトラインを構成の役割の色で並べたリスト（見るだけ）。下書きの横と、学習ガイドのモデル文のアウトラインの見本で使う。
 * 役割は `src/shared/outline-roles.ts`。色はアプリ全体で同じ（Topic = 青 / Reason = 緑 / Example = 橙 / Conclusion = 紫）。
 *
 * 複数のパラグラフの文章と、`P` を付けた項目のあるアウトライン（`usesClassTerms`）では、呼び方を授業のものに合わせ
 * （`TOPIC SENTENCE` / `SUPPORT 1` / `DETAIL` / `CONCLUSION`）、パラグラフごとに見出しで区切る（`docs/plans/archive/multi-paragraph-essay.md`）。
 */

/** 役割 → 色の接尾辞（CSS の `n-ts` / `hl-ts` / `p-ts` など）。 */
export const ROLE_KEY: Readonly<Record<Role, string>> = {
  topic: 'ts',
  reason: 'rs',
  example: 'ex',
  conclusion: 'cs',
}

/** @param generic opinion paragraph の呼び方（OPINION / REASON / EXAMPLE）ではなく、授業の呼び方で出す */
export function roleLabel(item: RoleItem, generic = false): string {
  switch (item.role) {
    case 'topic':
      return generic ? 'TOPIC SENTENCE' : 'OPINION'
    case 'reason':
      return `${generic ? 'SUPPORT' : 'REASON'} ${item.number ?? ''}`.trim()
    case 'example':
      return generic ? 'DETAIL' : 'EXAMPLE'
    case 'conclusion':
      return 'CONCLUSION'
  }
}

export function roleNodes(items: readonly RoleItem[], generic = false): HTMLElement[] {
  return items.map((item) => {
    const node = h(
      'div',
      { class: `node n-${ROLE_KEY[item.role]}` },
      h('small', {}, roleLabel(item, generic)),
      // タグだけで中身がまだ無い項目
      item.label === '' ? '…' : item.label,
    )
    node.style.marginLeft = `${item.level * 0.7}rem`
    return node
  })
}

/**
 * 読んだアウトライン（`readOutline`）を並べる。出すのは役割を付けた項目だけ（メモは出さない）。
 * `P` を付けた項目があれば、パラグラフごとに見出しを入れる（どのパラグラフにも属さない項目は先に並べる）。
 */
export function readingNodes(reading: OutlineReading): HTMLElement[] {
  const generic = usesClassTerms(reading)
  if (reading.paragraphs.length === 0) return roleNodes(reading.items, generic)
  return [
    ...roleNodes(reading.loose, generic),
    ...reading.paragraphs.flatMap((p) => [
      h(
        'div',
        { class: 'node n-para' },
        h('small', {}, `PARAGRAPH ${p.number}`),
        p.name === '' ? '…' : p.name,
      ),
      ...roleNodes(p.items, generic),
    ]),
  ]
}
