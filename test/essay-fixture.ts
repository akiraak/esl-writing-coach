/**
 * 複数のパラグラフの文章のアウトラインの実物（`2026-12-04-paragraph`。`docs/plans/archive/multi-paragraph-essay.md`）。
 * 綴りの誤りも含めて、書いたときのまま。
 */

/** 書いたときのまま（いちばん上に文章の題がある）。 */
export const ESSAY_ORIGINAL = [
  'Using Smartphone',
  '\tAdvantage',
  '\t\tTS: Using Smartphone has several advantages.',
  '\t\tS1',
  '\t\t\tContacting to friends anytime.',
  '\t\tD1',
  '\t\t\tif you want to go to somewhere, you can ask your friends right now.',
  '\t\tS2',
  '\t\t\tSearching Infomations.',
  '\t\tD2',
  '\t\t\tif you want to know good restaurant, you can search right now.',
  '\tDisadvantage',
  '\t\tTS',
  '\t\t\tDespite the advantages of using smartphone,  there are also some disadvantages.',
  '\t\tS1',
  '\t\t\tNotification sound can distract us when we are concentrating.',
  '\t\tD1',
  '\t\t\teven if you concentrate to studying, Notification sound interupt you.',
  '\t\tS2',
  '\t\t\tWe waste time on social media.',
  '\t\tD2',
  '\t\t\tEven if we have to go to bedearly, we may keep watching interesting videos.',
  '\t\tCS',
  '\t\t\tIn conclusion, using smartphone has both aspects advantages and disadvantages.',
].join('\n')

/** 題の行を除いて 1 段浅くしたもの（マップの操作のテストに使う。役割の印は `TS:` の 1 行だけ）。 */
export const ESSAY = ESSAY_ORIGINAL.split('\n')
  .slice(1)
  .map((row) => row.slice(1))
  .join('\n')

/**
 * 役割を手で付けた形（`docs/plans/archive/manual-outline-roles.md`。P = パラグラフ、detail はサポートの子）。
 */
export const ESSAY_MARKED = [
  'P: Advantage',
  '\tTS: Using Smartphone has several advantages.',
  '\tS: Contacting to friends anytime.',
  '\t\tD: if you want to go to somewhere, you can ask your friends right now.',
  '\tS: Searching Infomations.',
  '\t\tD: if you want to know good restaurant, you can search right now.',
  'P: Disadvantage',
  '\tTS: Despite the advantages of using smartphone,  there are also some disadvantages.',
  '\tS: Notification sound can distract us when we are concentrating.',
  '\t\tD: even if you concentrate to studying, Notification sound interupt you.',
  '\tS: We waste time on social media.',
  '\t\tD: Even if we have to go to bedearly, we may keep watching interesting videos.',
  '\tCS: In conclusion, using smartphone has both aspects advantages and disadvantages.',
].join('\n')
