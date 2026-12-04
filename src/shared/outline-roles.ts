import {
  findNode,
  type OutlineEdit,
  type OutlineNode,
  parseOutline,
  renameNode,
} from './outline.js'

/**
 * アウトラインの項目の構成の役割を読む。純関数。
 *
 * **役割は全部、手で付ける**（2026-12-04 ユーザーの決定。`docs/plans/archive/manual-outline-roles.md`）。自動で決めるのは番号だけ。
 * それまでは名前や字下げの深さから役割を決めていたが（`docs/plans/archive/outline-role-marks.md`）、思わぬ読み方になることが続いたのでやめた。
 *
 * - **印**: 名前の頭の `P:`（パラグラフ）/ `TS:`（Topic sentence）/ `S:`（サポート・理由）/ `D:`（detail・例）/ `CS:`（結論）。
 *   大文字で、`:`（全角の `：` も）が必ず要る。番号つき（`S1:`）も読むが、番号は使わない。マップで役割を選ぶと付く（`setRole`）
 * - **印の無い項目はメモ**（構成に数えない。`S1` だけの項目・`Example: …`・「結論」で始まる項目も、メモ）
 * - **パラグラフ**: `P` を付けた項目。その下（子孫）の役割つきの項目が、そのパラグラフに属する（いちばん近い `P` の祖先）。字下げ 0 でなくてよい。
 *   どの `P` の下にも無い役割つきの項目は「パラグラフの外」（`loose`。1 パラグラフの課題では `P` を付けなくてよいので、これが全部）
 * - **番号**: `P` は並び順。`S` はパラグラフの中（パラグラフの外はその中）の並び順。`D` はすぐ前の `S` の番号
 *
 * 役割の内部の名前は opinion paragraph のときのまま（`reason` = サポート、`example` = detail）。画面の呼び方は `usesClassTerms`。
 * 形式（1 パラグラフ / 複数のパラグラフの文章。課題のパラグラフ数で決まる）で読み方は変わらない。
 */

export type Role = 'topic' | 'reason' | 'example' | 'conclusion'
/** 項目に付けられる印（構成の役割と、パラグラフ）。 */
export type Mark = Role | 'paragraph'

/** 役割を選んだときに名前の頭に書く印（番号は書かない。並び順から振る）。 */
export const ROLE_MARK: Readonly<Record<Mark, string>> = {
  paragraph: 'P',
  topic: 'TS',
  reason: 'S',
  example: 'D',
  conclusion: 'CS',
}

/** 印の並び（マップのボタンと Alt+1〜5 の順）。 */
export const MARKS: readonly Mark[] = ['paragraph', 'topic', 'reason', 'example', 'conclusion']

export interface RoleItem {
  role: Role
  /** 中身（印は外したもの。印だけで中身がまだ無ければ空文字）。 */
  label: string
  /** リストでの字下げ（Topic・結論 = 0、理由 = 1、例 = 2）。 */
  level: number
  /** 理由（サポート）の番号（1 から）。理由でなければ null。 */
  number: number | null
  /** 本文の行（0 始まり）。 */
  line: number
}

export interface OutlineParagraph {
  /** 何番目のパラグラフか（1 から）。 */
  number: number
  /** `P` を付けた項目の行。 */
  line: number
  /** パラグラフの名前（`P:` の後ろ）。 */
  name: string
  /** このパラグラフに属する役割つきの項目（本文の順）。 */
  items: RoleItem[]
}

export interface LineRole {
  mark: Mark
  /** 属するパラグラフ（`OutlineReading.paragraphs` の何番目か。0 から）。パラグラフの外は -1。`P` の行は自分の番号。 */
  paragraph: number
  /** パラグラフ・サポートの番号。detail はすぐ前のサポートの番号（マップのバッジの `D1`。前にサポートが無ければ null）。ほかは null。 */
  number: number | null
  /** 印を外した中身。 */
  label: string
}

export interface OutlineReading {
  /** 複数のパラグラフの文章（課題のパラグラフ数が 2 以上）として開いているか。読み方は変わらない。 */
  multi: boolean
  /** `P` を付けた項目（本文の順）。 */
  paragraphs: OutlineParagraph[]
  /** どのパラグラフにも属さない役割つきの項目（本文の順）。 */
  loose: RoleItem[]
  /** 役割つきの項目の全部（本文の順。パラグラフの項目は入らない）。 */
  items: RoleItem[]
  /** 行 → 印。**印の無い行（メモ）は入っていない**。 */
  roles: Map<number, LineRole>
}

/** 印。1 = 印の字、2 = 番号（使わない）、3 = `:` の後ろの中身。 */
const MARK = /^\s*(P|TS|S|D|CS)\s*(\d+)?\s*[:：]\s*([\s\S]*)$/u

const MARK_OF: Readonly<Record<string, Mark>> = {
  P: 'paragraph',
  TS: 'topic',
  S: 'reason',
  D: 'example',
  CS: 'conclusion',
}

interface Parsed {
  mark: Mark
  /** `:` の後ろの中身（無ければ空文字）。 */
  content: string
}

/** 名前の頭の印を読む（印が無ければ null）。 */
export function parseMark(label: string): Parsed | null {
  const m = MARK.exec(label)
  const mark = m === null ? undefined : MARK_OF[m[1] ?? '']
  return m === null || mark === undefined ? null : { mark, content: (m[3] ?? '').trim() }
}

/** リストでの字下げ。 */
const LEVEL: Readonly<Record<Role, number>> = { topic: 0, reason: 1, example: 2, conclusion: 0 }

export function readOutline(text: string, multi = false): OutlineReading {
  // 字下げ 0 の行が 1 つでも根にしない（どの行も同じように読む）
  const { root } = parseOutline(text, '', true)
  const paragraphs: OutlineParagraph[] = []
  const loose: RoleItem[] = []
  const items: RoleItem[] = []
  const roles = new Map<number, LineRole>()

  /** 属する先（パラグラフか、パラグラフの外）ごとの、サポートの番号。 */
  interface Group {
    index: number
    items: RoleItem[]
    supports: number
  }
  const outside: Group = { index: -1, items: loose, supports: 0 }

  const visit = (node: OutlineNode, group: Group) => {
    const parsed = parseMark(node.label)
    let below = group
    if (parsed?.mark === 'paragraph') {
      const paragraph: OutlineParagraph = {
        number: paragraphs.length + 1,
        line: node.line,
        name: parsed.content,
        items: [],
      }
      paragraphs.push(paragraph)
      roles.set(node.line, {
        mark: 'paragraph',
        paragraph: paragraph.number - 1,
        number: paragraph.number,
        label: parsed.content,
      })
      below = { index: paragraph.number - 1, items: paragraph.items, supports: 0 }
    } else if (parsed !== null) {
      const role = parsed.mark
      if (role === 'reason') group.supports += 1
      const item: RoleItem = {
        role,
        label: parsed.content,
        level: LEVEL[role],
        number: role === 'reason' ? group.supports : null,
        line: node.line,
      }
      group.items.push(item)
      items.push(item)
      roles.set(node.line, {
        mark: role,
        paragraph: group.index,
        number:
          role === 'reason' || role === 'example'
            ? group.supports === 0
              ? null
              : group.supports
            : null,
        label: parsed.content,
      })
    }
    for (const child of node.children) visit(child, below)
  }
  for (const node of root.children) visit(node, outside)
  return { multi, paragraphs, loose, items, roles }
}

/**
 * 役割を授業の呼び方（Topic sentence / サポート / detail）で出すか。複数のパラグラフの文章と、`P` を付けた項目のあるアウトラインはこちら。
 * それ以外（1 パラグラフの opinion paragraph）は「意見 / 理由 / 例」。
 */
export function usesClassTerms(reading: OutlineReading): boolean {
  return reading.multi || reading.paragraphs.length > 0
}

/** 役割を付けられる行か（本文にある項目ならどれでも。仮の中心には付けられない）。 */
export function canSetRole(text: string, line: number): boolean {
  return line >= 0 && findNode(parseOutline(text, '', true), line) !== null
}

/**
 * 役割を付ける（名前の頭の印を付け替える。`null` は印を外す = メモにする）。中身は変えない。
 * 付けられない行・変わらないときは null。
 */
export function setRole(
  text: string,
  line: number,
  mark: Mark | null,
  multiRoot = false,
): OutlineEdit | null {
  const node = line < 0 ? null : findNode(parseOutline(text, '', true), line)
  if (node === null) return null
  const parsed = parseMark(node.label)
  const content = parsed === null ? node.label : parsed.content
  if (mark === null) {
    // 印だけの行は、印を外すと名前が無くなるので外せない
    return parsed !== null && content !== '' ? renameNode(text, line, content, multiRoot) : null
  }
  if (parsed?.mark === mark) return null
  const head = ROLE_MARK[mark]
  return renameNode(text, line, content === '' ? `${head}:` : `${head}: ${content}`, multiRoot)
}

/**
 * 名前を変える。印の付いた行は**中身だけ**を書き換える（印は残す。マップには中身だけを出すため）。
 * 打った名前そのものが印で始まっていれば（`D: …`）、その印に付け替える。
 */
export function renameContent(
  text: string,
  line: number,
  content: string,
  multiRoot = false,
): OutlineEdit | null {
  const node = line < 0 ? null : findNode(parseOutline(text, '', true), line)
  const parsed = node === null ? null : parseMark(node.label)
  if (parsed === null || parseMark(content) !== null) {
    return renameNode(text, line, content, multiRoot)
  }
  if (content.trim() === '') return null
  return renameNode(text, line, `${ROLE_MARK[parsed.mark]}: ${content.trim()}`, multiRoot)
}

/** 役割つきの項目を、上から並べる（パラグラフの項目は入らない）。 */
export function outlineRoles(text: string): RoleItem[] {
  return readOutline(text).items
}

/** 理由の数（タイルの「理由 3」）。 */
export function countReasons(text: string): number {
  return countRole(outlineRoles(text), 'reason')
}

/** その役割の項目の数。 */
export function countRole(items: readonly RoleItem[], role: Role): number {
  return items.filter((item) => item.role === role).length
}

/** 例（detail）の無い理由（サポート）。すぐ後ろの項目が例でないもの。 */
export function bareReasons(items: readonly RoleItem[]): RoleItem[] {
  return items.filter(
    (item, index) => item.role === 'reason' && items[index + 1]?.role !== 'example',
  )
}
