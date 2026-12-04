# 複数のパラグラフの文章では、パラグラフの項目に役割を付けない

## 目的・背景

2026-12-04、「アウトラインの項目に役割を付ける」（`docs/plans/archive/outline-role-marks.md`）の直後に、ユーザーから
「構造がおかしくなりました。Disadvantage はパラグラフだけど TS タグが付いてしまっていて以下の構造が崩れてしまいました」。

本物のアウトライン（読み取り専用で確かめた）:

```
Disadvantage
	Despite the advantages of using smartphone,  there are also some disadvantages.
	Notification sound can distract us when we are concentrating.
		even if you concentrate to studying, Notification sound interupt you.
	S2
		We waste time on social media.
	…
```

今までの書き方（`TS` の項目の下に中身）を手で直す途中で、`TS` の項目を消して中身を 1 段上げた形。データは壊れていない。
読み方の決まり「パラグラフの中に `TS` を付けた項目が無ければ、**パラグラフの項目が topic sentence**」のせいで、
`TS` の印が無くなったとたんに Disadvantage が topic sentence になり、その下が 1 つずつずれた（Despite … = S1、Notification … = S2、S2 = S3）。

複数のパラグラフの文章では「字下げ 0 の項目 = パラグラフ」と決めてある（2026-12-04 ユーザーの決定）ので、パラグラフの項目が役割を持つのがおかしい。

## 対応方針

複数のパラグラフの文章（課題のパラグラフ数が 2 以上）だけ、読み方を変える。

- **パラグラフの項目は、いつもパラグラフの名前**（役割なし。バッジも出ない）
- `TS` を付けた項目が無いパラグラフでは、**最初の子が topic sentence**（印の無いとき。topic sentence はパラグラフの最初の文なので）。
  その次の子からはサポート、サポートの子は detail（今までどおり）
- 最初の子に別の役割（`S` など）を付けていれば topic sentence は無く、型のチェックが「topic sentence が無い」と出す
  （「どのパラグラフにも topic sentence」のチェックが意味を持つようになる）
- 1 パラグラフの形式（中心 = 意見）は変えない

ユーザーの今のアウトラインは、手を入れなくても正しく読まれるようになる（Despite … = TS、Notification … = S1、その子 = D1、S2 …）。

## 影響範囲

- `src/shared/outline-roles.ts`（`readOutline`）、問いの文言（`i18n`）、早見、AI のアウトラインの読み方の説明、学習ガイドの書き方、`CLAUDE.md`
- テスト: `outline-roles`・`outline-checks`・`outline-prompts`・`multi-paragraph-ai`

## テスト方針

- ユーザーの今のアウトラインそのものをテストに入れる（パラグラフの項目は名前・最初の子が TS・ずれない）
- ブラウザで、DB のコピーを開いてバッジと型のチェックを確かめる

## 実施の記録（2026-12-04）

- `readOutline` を直した（複数のパラグラフの文章では、字下げ 0 の項目はいつも名前。`TS` を付けた項目が無ければ最初の子が topic sentence）
- 問いの文言（「最初の子に topic sentence を書く」）・早見・AI のアウトラインの読み方の説明・学習ガイドの書き方を合わせた
- テスト: ユーザーの今のアウトラインそのものを入れた（453 件）。型チェック・lint も通る
- ブラウザ（ヘッドレスの Chrome・DB のコピー）: Disadvantage にバッジが出ない／Despite … = TS（枠だけ = 自動）／Notification … = S1・その子 = D1／
  今までの書き方の S2・D2・CS も一緒に読める／型のチェックは 5 つとも ✓／下書きの横のリストも同じ並び。本物の DB には書いていない
