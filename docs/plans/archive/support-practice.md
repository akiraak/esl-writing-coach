# 練習を「topic sentence にサポートを書く」形にする

2026-12-07 作成。

## 目的・背景

`archive/free-writing-practice.md` の問い（What do you like to do on rainy days? など）は「ESL っぽくない」とのこと。Claude Code の会話の中で出した次の形がよかったので、アプリの練習で出せるようにする（ユーザーの依頼）。

1. **Topic sentence** が 1 つ出る（Living in a big city has several advantages.）。「利点を 1 つ挙げて、この文を支える 1 文を書く」と、することが 1 つに決まっている
2. 書いた文（First, when I lived in Osaka, I can have a deliciouse and cheep food. There are Takoyaki and Okonomiyaki.）を、AI が書いた内容を生かして **Support**（広く言う文）と **Detail**（体験）に分けて直す。理由と文法・綴りも短く伝える
3. 直した文でできた「ここまでのパラグラフ」を見ながら、次の 1 文（2 つ目のサポート）を書く

## 対応方針

- **お題**: AI が 10 個ずつ作る（今と同じ補充）。topic sentence・日本語訳・「することの説明」（日本語 1 文）。topic sentence は、サポートを 2 つ以上挙げられる ESL の定番の形（advantages / reasons / ways / 意見など）で、身近な体験から書けるもの
- **書く順番はアプリが決める**（`nextStep`）: サポート → その detail → 2 つ目のサポート → その detail → 結論 → できあがり。1 回に両方書けていれば detail は飛ばす。いつやめてもよい
- **返事**: 一言・役割ごとに直した英文（`parts`）・覚えておくとよいこと（4 つまで）。書いた内容から文を作れないとき（「分からない」・意味が取れない）は `parts` を空にして考えるヒントを返し、同じ文をもう一度書く
- 点数・合否・お手本は出さない。日本語が混じってよい。これは前の形のまま
- **保存**: 版 7 で `practice_topics(id, json, created_at, text, turns_json, written_at, skipped_at)`。`text` は返事待ち・返事に失敗した文（返事が付いたら NULL）、`turns_json` はやりとりの全部。前の `writing_prompts` は残すだけで読まない（問いの形が違う）
- **画面**: topic sentence → ここまでのパラグラフ（役割の色）→ 直前の返事 → 次にすること（英語の指示と日本語の説明・書き出し）→ 書く欄

## 影響範囲

`src/shared/practice.ts`・`src/ai/practice.ts`・`src/paragraphs/practice-store.ts`・`database.ts`・`src/server/api.ts`・`src/browser/views/practice.ts`・i18n・CSS・テスト・`CLAUDE.md`

## テスト方針

書く順番、出力の検証（役割・日本語の混入・空の `parts`）、やりとりの保存と失敗したときの文の残り方、版 6 → 7。本物の AI で会話と同じ答えを送り、画面はヘッドレスの Chrome と別の DB で通す。
