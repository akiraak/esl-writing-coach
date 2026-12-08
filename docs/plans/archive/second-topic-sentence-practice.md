# 練習: 2 つ目のパラグラフの topic sentence

2026-12-08 作成。同日、ユーザーが「おすすめどおり」と決めて実装した。

## 目的・背景

2 つのパラグラフの文章で、2 つ目のパラグラフの topic sentence を書く練習がしたい（ユーザーの要望）。
1 つ目の topic sentence と違い、1 文で 2 つのことをする。

1. **前のパラグラフとつなぐ**（Despite the advantages of using smartphones, …）
2. **2 つ目のパラグラフで何を言うかを示す**（… there are also some disadvantages.）

今の「Topic sentence」の練習は 1 つのパラグラフだけなので、1 が練習できない。
授業の課題（`2026-12-04-paragraph`。スマートフォンの良い点 → 悪い点）もこの形。

## 練習の形

練習画面の上の選ぶ所に **「2nd topic sentence」** を足す（Topic sentence の隣。`#/practice/second-topic`）。

```
Paragraph 1
  Topic sentence  Using a smartphone has several advantages.
                  スマートフォンを使うことには、いくつかの利点がある。
  Support 1       First, people can contact their friends anytime.
  Support 2       Second, they can find information quickly.

Paragraph 2
  Support 1       First, people may spend too much time on their phones.
  Support 2       Second, looking at a small screen is bad for their eyes.

Write the topic sentence for Paragraph 2.
パラグラフ 1 とつなげて、パラグラフ 2 で何を言うかを広く言う 1 文を書いてください。
書き出しの例: Despite … , / On the other hand, …
```

- 1 文をまるごと書く。空欄・お手本・点数・合否は無い（ほかの練習と同じ）
- 見せるのは topic sentence とサポートだけ。detail まで出すと 9 文になり、読む方が長くなる
- 書けたら、その文がパラグラフ 2 の頭に入り、比較（書いた文・直した文）・一言・覚えておくとよいこと・次のお題へ、は今と同じ

### 2 つのパラグラフの関係

お題ごとにアプリが選び、書き出しの例も合わせて変える（表現は学習ガイドの「パラグラフをつなぐ」と同じもの）。

| 関係 | 例 | 書き出しの例 | 10 個のうち |
|---|---|---|---|
| 反対の面 | 良い点 → 悪い点、悪い点 → 良い点 | `Despite … ,` / `On the other hand, …` | 6 |
| 比べる | 都会の暮らし → 田舎の暮らし | `While … , …` / `On the other hand, …` | 2 |
| 付け加える | 健康への良さ → お金の面の良さ | `In addition to … ,` / `Apart from … ,` | 2 |

授業の課題が良い点 → 悪い点なので、反対の面を多くする。

## AI の返事

今の返事のプロンプトに、この練習のときだけ次を足す。

- 見ること: 前のパラグラフとつながっているか、パラグラフ 2 のサポートを 2 つともまとめているか。サポートの中身を並べていないか
- **つなぎが無ければ、つなぎの言葉だけを足して直し**、理由を最初の tip に書く（「内容は足さない」の例外はこれだけ）
- パラグラフ 1 の話だけ・関係が逆（悪い点なのに良い点と書いた）なら、英文を返さずヒントだけ
- つなぎの文法も誤りなら直す（`Despite` の後ろは名詞・-ing、`While` の後ろは主語 + 動詞、`On the other hand,` は前の文とコンマでつながない）
- 正しくつながっていれば、別のつなぎ方に書き換えない
- お題を作るときの topic sentence（パラグラフ 2）は作らせず、渡さない

## 作り方

### お題は別に溜める

今のお題（1 つのパラグラフ）は、2 つ目のパラグラフと組にできないもの（「〜する方法」など）が多いので、共通にしない。

- 保存は今の表 `practice_topics` のまま。お題の JSON に `pair`（2 つのパラグラフの関係と、それぞれのサポート 2 つ）を足す。`given` は使わない（空）
- `pair` のあるお題は 2nd topic sentence だけ、無いお題はほかの練習だけで使う（`isUsable`）
- `mode` の列には `second` を書く。列は文字列なので **DB の版は上げない**
- 10 個ずつ作り、3 つ以下で裏で補充するのは同じ。重なりを避けるための最近の 40 個は、`pair` のあるものどうし・無いものどうしで渡す
- 作っている途中のものを待つ仕組み（`stockingPractice`）は、2 種類を別々に持つ（今は 1 つなので、別の種類の完成を待って「お題がありません」になる）

### Phase

1. **型とお題**: `src/shared/practice.ts`（`second`・`pair`・関係の選び方・使えるお題・指示）、`src/shared/route.ts`、保存と読み込み
2. **AI とサーバ**: `src/ai/practice.ts`（組のお題のプロンプト・スキーマ・検証、返事に 2 つのパラグラフを渡す）、`src/ai/client.ts`、`src/server/api.ts`（種類ごとの補充）
3. **画面**: `views/practice.ts`（パラグラフ 1・2 に分けて出す）、`views/practice-list.ts`（パラグラフ 1 を薄く、書いた文に色）、i18n、CSS
4. **確認と記録**: 本物の AI・画面の確認、`CLAUDE.md`、`DONE.md`

## 影響範囲

上のファイルとテスト。今ある 5 つの練習、書いたもの、溜めてあるお題は変わらない。

## テスト方針

- 純関数: 関係の割り当て（6 / 2 / 2）、`pair` の有無で使うお題が分かれる、1 つ書いたら終わる、お題の検証（日本語が混じる・欠けているものを落とす）、前の JSON も読める
- API: 2 種類の補充が重なっても、それぞれ 1 回だけ AI を呼ぶ。返事に渡すもの
- 本物の AI（別の DB）で、次の文を送って確かめる
  - `Despite the advantages of using smartphone, there are also some disadvantages.`（課題で書いた文。直すのは smartphone だけのはず）
  - `There are some disadvantages.`（つなぎが無い）
  - `Despite smartphones are useful, there are some problems.`（Despite の後ろが文）
  - `Smartphones are very useful.`（パラグラフ 1 の話。ヒントだけのはず）
- 画面: ヘッドレスの Chrome で、書く → 返事 → 次のお題 → 一覧

## 決めたこと（どちらもおすすめのとおり）

1. **見せる量**: topic sentence とサポートだけ（おすすめ）か、detail も入れた全文か
2. **関係の割合**: 反対の面を多く、比べる・付け加えるも混ぜる（おすすめ）か、授業の課題と同じ良い点 ⇄ 悪い点だけか

## やらないこと

- 2 つのパラグラフを通して書く練習、2 つ目のパラグラフのサポート・detail・結論の練習（1 つのパラグラフの練習と書き方が同じ。要望が出たら考える）
