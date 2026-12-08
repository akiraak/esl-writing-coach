/**
 * 2 つの英文を語と句読点の単位で比べる（練習の「書いた文」と「直した文」。`docs/plans/archive/practice-compare.md`）。
 * 大文字と小文字の違いも変わった所とする。
 */

export interface DiffPiece {
  text: string
  /** もう片方に無い（消えた・足された・変わった）。 */
  changed: boolean
}

/** 語・空白・句読点に分ける（つなげると元に戻る）。 */
function tokenize(text: string): string[] {
  return text.match(/\s+|[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*|[^\s\p{L}\p{N}]/gu) ?? []
}

const isSpace = (token: string) => token.trim() === ''

/** 同じ印の続きをまとめる。空白は、前後の語が両方変わったときだけ変わったことにする。 */
function toPieces(tokens: readonly string[], kept: ReadonlySet<number>): DiffPiece[] {
  const pieces: DiffPiece[] = []
  for (const [i, text] of tokens.entries()) {
    const changed = isSpace(text)
      ? i > 0 && i < tokens.length - 1 && !kept.has(i - 1) && !kept.has(i + 1)
      : !kept.has(i)
    const last = pieces.at(-1)
    if (last?.changed === changed) last.text += text
    else pieces.push({ text, changed })
  }
  return pieces
}

/** `before` と、`after`（いくつかの文をつなげたもの）を比べる。`after` は文ごとに返す。 */
export function diffWords(
  before: string,
  after: readonly string[],
): { before: DiffPiece[]; after: DiffPiece[][] } {
  const a = tokenize(before)
  const sentences = after.map(tokenize)
  const aWords = a.flatMap((token, index) => (isSpace(token) ? [] : [{ token, index }]))
  const bWords = sentences.flatMap((tokens, sentence) =>
    tokens.flatMap((token, index) => (isSpace(token) ? [] : [{ token, index, sentence }])),
  )
  // 最長共通部分列の長さ（lengths[i][j] = aWords の i 番目から・bWords の j 番目から）
  const lengths = Array.from({ length: aWords.length + 1 }, () =>
    new Array<number>(bWords.length + 1).fill(0),
  )
  const at = (i: number, j: number) => lengths[i]?.[j] ?? 0
  for (let i = aWords.length - 1; i >= 0; i--) {
    for (let j = bWords.length - 1; j >= 0; j--) {
      const row = lengths[i] as number[]
      row[j] =
        aWords[i]?.token === bWords[j]?.token
          ? at(i + 1, j + 1) + 1
          : Math.max(at(i + 1, j), at(i, j + 1))
    }
  }
  const keptBefore = new Set<number>()
  const keptAfter = sentences.map(() => new Set<number>())
  let i = 0
  let j = 0
  while (i < aWords.length && j < bWords.length) {
    const x = aWords[i]
    const y = bWords[j]
    if (x === undefined || y === undefined) break
    if (x.token === y.token) {
      keptBefore.add(x.index)
      keptAfter[y.sentence]?.add(y.index)
      i += 1
      j += 1
    } else if (at(i + 1, j) >= at(i, j + 1)) i += 1
    else j += 1
  }
  return {
    before: toPieces(a, keptBefore),
    after: sentences.map((tokens, s) => toPieces(tokens, keptAfter[s] ?? new Set())),
  }
}
