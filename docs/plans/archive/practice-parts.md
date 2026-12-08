# 練習: 各パーツだけの練習

2026-12-08 作成。

## 目的
パラグラフ全体だけでなく、topic sentence・サポート・detail・結論のどれか 1 つだけを続けて練習したい（ユーザーの要望「文章全体だけではなく、各パーツだけの練習もしたい」）。

## 方針
- 練習画面の上に「パラグラフ全体 / Topic sentence / Support / Detail / Conclusion」を並べる。既定は今までどおり全体。URL は `#/practice/topic`・`support`・`detail`・`conclusion`
  （前にやめた「種類選び」は穴埋めのもの。今回はユーザーの要望なので、書くパーツだけを選べるようにする）
- パーツの練習は、書くのに要る文を見せて 1 つだけ書く。書けたら返事（比較・一言・覚えておくとよいこと）を見て、次のお題へ
  - Topic sentence: サポートと detail 2 組を見せる（お題の topic sentence は見せない。AI にも渡さない）／ Support: topic sentence ／ Detail: topic sentence とサポート 1 つ ／ Conclusion: そこまでの全文
  - 空欄は出さない・お手本は見せない・合否と点数は無い（全体の練習と同じ）。ヒントだけの返事なら同じ文をもう一度
- **お題は共通で溜める**: AI がお題を作るときに、サポートと detail 2 組（`given`）も作る。どの練習でも使える。前に作ったお題（`given` が無い）は全体とサポートだけで使い、ほかの練習では足りなければ作り足す
- Topic sentence の練習だけは、溜めたお題を後ろから出す（ほかの練習と同じお題だと、書く文が先に見えてしまう）
- どの練習で書いたかを DB に残す（版 8。`practice_topics.mode`。NULL = 全体）。一覧にも出す

## 影響範囲
`src/shared/practice.ts`・`route.ts`・`src/ai/practice.ts`・`src/paragraphs/`（DB の版 8）・`src/server/api.ts`・`src/browser/`・i18n・CSS・テスト・`CLAUDE.md`

## テスト
書く文の決め方・見せる文・お題の検証・版 7 からの移行・API。本物の AI で 4 つのパーツの返事を確かめ、画面はヘッドレスの Chrome で別の DB を使って見る
