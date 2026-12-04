import { type Lang, MESSAGES } from './i18n/index.js'
import { MIN_REASONS } from './outline-checks.js'
import {
  bareReasons,
  countRole,
  type Mark,
  type Role,
  type RoleItem,
  readOutline,
  usesClassTerms,
} from './outline-roles.js'

/**
 * アウトラインの画面でマップの上に出す、選んでいる項目に合わせた問い（AI なし。`docs/plans/archive/ideas-outline.md`）。純関数。
 *
 * マップの上で「この項目に何を書くか」と「次に何を足すか」を出して、空のマップから埋めていけるようにする。
 * 役割は項目に付けたものだけ（`outline-roles.ts`。`docs/plans/archive/manual-outline-roles.md`）。役割の無い項目はメモで、役割の付け方を案内する。
 * 全体で足りないものは型のチェック（`outline-checks.ts`）が受け持つ。
 *
 * 複数のパラグラフの文章（`multi`）と、`P` を付けた項目のあるアウトラインでは、opinion paragraph の言葉（意見・理由）ではなく
 * topic sentence・サポート・detail の言葉で出す（`generic`。`usesClassTerms`）。
 */

export interface OutlinePrompt {
  /** 選んでいる項目に付けた印（構成の役割かパラグラフ）。メモは `'memo'`。空のマップ・仮の中心は null。 */
  mark: Mark | 'memo' | null
  /** 選んでいる項目の構成の役割（色に使う）。パラグラフ・メモ・空のマップ・仮の中心は null。 */
  role: Role | null
  /** この項目に書くこと。 */
  write: string
  /** 次にすること（無ければ null）。 */
  next: string | null
  /** 役割の名前を topic sentence・サポート・detail の言葉で出すか（`usesClassTerms`）。 */
  generic: boolean
}

/**
 * @param text アウトラインの本文（入力中なら仮の枝を入れたもの）
 * @param line 選んでいる項目の行（仮の中心は -1）
 * @param multi 複数のパラグラフの文章か（課題のパラグラフ数が 2 以上）
 */
export function outlinePrompt(
  text: string,
  line: number,
  lang: Lang,
  multi = false,
): OutlinePrompt {
  const reading = readOutline(text, multi)
  const generic = usesClassTerms(reading)
  const m = MESSAGES[lang].outlinePrompts
  const v = generic ? m.generic : m.opinion
  const { paragraphs } = reading
  const base = { mark: null, role: null, next: null, generic }
  if (text.trim() === '') return { ...base, write: v.empty }

  /** そのまとまり（パラグラフか、パラグラフの外）で次に足りないもの（そろっていれば null）。 */
  const missing = (items: readonly RoleItem[], wantsConclusion: boolean): string | null => {
    if (countRole(items, 'topic') === 0) return v.addTopic
    if (countRole(items, 'reason') < MIN_REASONS) return v.addSupport
    if (bareReasons(items).length > 0) return v.addDetail
    if (wantsConclusion && countRole(items, 'conclusion') === 0) return v.addConclusion
    return null
  }

  const info = reading.roles.get(line)
  if (info === undefined) {
    // 仮の中心（本文に無い）
    if (line < 0) {
      return generic
        ? { ...base, write: m.generic.center(paragraphs.length), next: m.generic.addParagraph }
        : { ...base, write: m.opinion.overall, next: missing(reading.loose, true) ?? m.toDraft }
    }
    // 役割の無い項目 = メモ
    return { ...base, mark: 'memo', write: m.memo.write, next: m.memo.next }
  }

  const paragraph = paragraphs[info.paragraph]
  const isLast = paragraph === undefined ? paragraphs.length === 0 : paragraph === paragraphs.at(-1)
  const items = paragraph?.items ?? reading.loose
  if (info.mark === 'paragraph') {
    return {
      ...base,
      mark: 'paragraph',
      write: m.generic.paragraph,
      // そろっていれば: 最後のパラグラフは次のパラグラフか下書きへ、途中のパラグラフは topic sentence の見直し
      next: missing(items, isLast) ?? (isLast ? m.generic.moreOrDraft : m.generic.checkTopic),
    }
  }
  const role = info.mark
  const made = { ...base, mark: role, role, write: v.write[role] }
  switch (role) {
    case 'topic':
      return { ...made, next: missing(items, isLast) ?? v.checkTopic }
    case 'reason': {
      const isBare = bareReasons(items).some((item) => item.line === line)
      return { ...made, next: isBare ? v.addDetail : v.moreSupports }
    }
    case 'example':
      return { ...made, next: m.moreConcrete }
    case 'conclusion':
      return { ...made, next: m.toDraft }
  }
}
