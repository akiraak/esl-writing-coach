import { type CountRange, EMPTY_RANGE, isMultiRange } from './assignment.js'
import { type Lang, MESSAGES } from './i18n/index.js'
import { bareReasons, countRole, type OutlineParagraph, readOutline } from './outline-roles.js'

/**
 * アウトラインが型に合っているかのチェック（AI なし。`docs/plans/archive/outline-ai-feedback.md`）。純関数。
 * 数えるのは**役割を付けた項目だけ**（`outline-roles.ts`。役割の無い項目はメモで、数えない。`docs/plans/archive/manual-outline-roles.md`）。
 *
 * - 1 パラグラフの形式（opinion paragraph の型）: 意見が 1 つ／理由が 2〜3 つ／どの理由にも例／結論
 * - 複数のパラグラフの文章（課題のパラグラフ数が 2 以上。`docs/plans/archive/multi-paragraph-essay.md`）:
 *   パラグラフの数／どのパラグラフにも topic sentence／どのパラグラフにもサポートが 2〜3 つ／どのサポートにも detail／
 *   **最後のパラグラフ**に結論（ほかのパラグラフの結論は求めない）
 */

export interface OutlineCheck {
  ok: boolean
  label: string
  /** 足りないときの説明。 */
  detail: string
}

export const MIN_REASONS = 2
export const MAX_REASONS = 3

const firstLine = (label: string) => label.split('\n')[0] ?? ''

/**
 * @param paragraphs 課題のパラグラフ数の指定（2 以上なら複数のパラグラフの文章としてチェックする）
 */
export function checkOutline(
  text: string,
  lang: Lang,
  paragraphs: CountRange = EMPTY_RANGE,
): OutlineCheck[] {
  if (isMultiRange(paragraphs)) return checkMulti(text, lang, paragraphs)
  const m = MESSAGES[lang].outlineChecks
  const { items } = readOutline(text)
  const topics = countRole(items, 'topic')
  const reasons = countRole(items, 'reason')
  const hasConclusion = items.some((i) => i.role === 'conclusion')
  const bare = bareReasons(items).map((item) => firstLine(item.label))

  return [
    {
      ok: topics === 1,
      label: m.oneTopic,
      detail: topics === 0 ? m.noTopic : m.manyTopics(topics),
    },
    {
      ok: reasons >= MIN_REASONS && reasons <= MAX_REASONS,
      label: m.reasons(MIN_REASONS, MAX_REASONS),
      detail: reasons < MIN_REASONS ? m.fewReasons(reasons) : m.manyReasons(reasons),
    },
    {
      ok: reasons > 0 && bare.length === 0,
      label: m.examples,
      detail: reasons === 0 ? m.noReasons : m.bareReasons(bare.join(' / ')),
    },
    {
      ok: hasConclusion,
      label: m.conclusion,
      detail: m.noConclusion,
    },
  ]
}

function checkMulti(text: string, lang: Lang, range: CountRange): OutlineCheck[] {
  const m = MESSAGES[lang].outlineChecks.multi
  const c = MESSAGES[lang].counts
  const all = readOutline(text, true).paragraphs
  const count = all.length
  const { min, max } = range
  const wanted =
    min !== null && max !== null
      ? min === max
        ? c.count(min, 'paragraphs')
        : c.between(min, max, 'paragraphs')
      : min !== null
        ? c.atLeast(min, 'paragraphs')
        : c.atMost(max ?? 0, 'paragraphs')
  const few = min !== null && count < min
  const many = max !== null && count > max

  const name = (p: OutlineParagraph) => m.paragraph(p.number, firstLine(p.name))
  const list = (ps: readonly OutlineParagraph[]) => ps.map(name).join(' / ')

  const noTopic = all.filter((p) => countRole(p.items, 'topic') === 0)
  const badSupports = all.filter((p) => {
    const n = countRole(p.items, 'reason')
    return n < MIN_REASONS || n > MAX_REASONS
  })
  const supports = all.reduce((sum, p) => sum + countRole(p.items, 'reason'), 0)
  const bare = all.flatMap((p) =>
    bareReasons(p.items).map((item) => m.inParagraph(p.number, firstLine(item.label))),
  )
  const last = all.at(-1)

  return [
    {
      ok: count > 0 && !few && !many,
      label: m.count(wanted),
      detail: many ? m.tooMany(count) : m.tooFew(count),
    },
    {
      ok: count > 0 && noTopic.length === 0,
      label: m.topics,
      detail: count === 0 ? m.noParagraphs : m.noTopic(list(noTopic)),
    },
    {
      ok: count > 0 && badSupports.length === 0,
      label: m.supports(MIN_REASONS, MAX_REASONS),
      detail:
        count === 0
          ? m.noParagraphs
          : m.badSupports(
              badSupports
                .map((p) => m.supportCount(name(p), countRole(p.items, 'reason')))
                .join(' / '),
            ),
    },
    {
      ok: supports > 0 && bare.length === 0,
      label: m.details,
      detail: supports === 0 ? m.noSupports : m.bareSupports(bare.join(' / ')),
    },
    {
      ok: last?.items.some((item) => item.role === 'conclusion') ?? false,
      label: m.conclusion,
      detail: m.noConclusion,
    },
  ]
}
