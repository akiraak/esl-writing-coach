import {
  addChild,
  findNode,
  moveNode,
  type Outline,
  type OutlineEdit,
  type OutlineNode,
  parentOf,
  parseOutline,
} from './outline.js'
import { parseMark } from './outline-roles.js'

/**
 * AI の理由・例の候補を、アウトラインに項目として足す（`docs/plans/archive/add-ideas-to-map.md`）。純関数。
 *
 * - 理由を 1 項目、その例を子として入れる。**足した項目はメモ**（役割は全部、手で付ける。`outline-roles.ts`）
 * - 入れるのは、選んでいる項目の属するパラグラフ（いちばん近い `P`。自分も含む）の子。どのパラグラフの中でもなければ中心の子。
 *   その子に結論（`CS`）があればその前、無ければ最後
 * - アウトラインが空なら、意見を中心に書いてから足す（`multiRoot` では中心が課題のテーマなので書かない）
 */

export interface IdeaToAdd {
  /** その立場の意見（アウトラインが空のときに中心に書く）。 */
  opinion: string
  reason: string
  examples: readonly string[]
}

/** 1 行の名前にする。リスト記号・役割の印・行末の `\` は、本文では別の意味になるので落とす。 */
function plain(value: string): string {
  const line = value
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[-*+] /, '')
    .replace(/\\+$/, '')
    .trim()
  return parseMark(line)?.content ?? line
}

function targetOf(outline: Outline, selected: number): OutlineNode {
  let node = findNode(outline, selected)
  while (node !== null) {
    if (parseMark(node.label)?.mark === 'paragraph') return node
    node = parentOf(outline, node.line)
  }
  return outline.root
}

/** 足したあとの本文と、足した理由の行。理由が空なら null。 */
export function addIdea(
  text: string,
  selected: number,
  idea: IdeaToAdd,
  multiRoot = false,
): OutlineEdit | null {
  const reason = plain(idea.reason)
  if (reason === '') return null
  let base = text
  const opinion = plain(idea.opinion)
  if (text.trim() === '' && !multiRoot && opinion !== '') {
    base = addChild(text, -1, opinion)?.text ?? text
  }
  const target = targetOf(parseOutline(base, '', multiRoot), selected)
  const conclusion = target.children.findLastIndex(
    (child) => parseMark(child.label)?.mark === 'conclusion',
  )
  const added = addChild(base, target.line, reason, multiRoot)
  if (added === null) return null
  let result = added.text
  for (const example of idea.examples.map(plain)) {
    if (example !== '') result = addChild(result, added.line, example, multiRoot)?.text ?? result
  }
  if (conclusion === -1) return { text: result, line: added.line }
  return moveNode(result, added.line, target.line, conclusion, multiRoot)
}

/** その理由の項目がもうあるか（役割の印の有無は問わない）。 */
export function hasIdea(text: string, reason: string): boolean {
  const wanted = plain(reason)
  const visit = (node: OutlineNode): boolean =>
    (node.line >= 0 && plain(node.label) === wanted) || node.children.some(visit)
  return wanted !== '' && visit(parseOutline(text, '', true).root)
}
