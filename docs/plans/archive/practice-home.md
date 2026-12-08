# 練習の入口を一覧の画面にする

2026-12-08 作成。同日、ユーザーがプランを見て「進めて」と決め、実装した。

## 目的・背景

ヘッダの「練習」（Practice）を押すと、今はすぐ「パラグラフ全体」のお題が出る。一覧は、そこからさらにリンクを押した先にある。
入口を一覧にして、その上で何を練習するかを選び、説明を読んでから始められるようにする（ユーザーの要望）。

> 画面右上 Practice のリンク先は一覧にして、その画面の上部に練習作成のボタンを作る。ボタンの下には現在と同様の説明と開始ボタンを入れる。

## 画面

### 練習の入口（`#/practice`）

```
New practice
[Whole paragraph] [Topic sentence] [2nd topic sentence] [Support] [Detail] [Conclusion]
┌──────────────────────────────────────────────────────────┐
│ Write a detail for a supporting sentence.                │
│ topic sentence とサポートを 1 つ見せます。そのサポートを、    │
│ 例や自分の体験で具体的にしてください。1〜2 文で大丈夫です。    │
│ 書き出しの例: For example, …                              │
│                                              [ Start → ] │
└──────────────────────────────────────────────────────────┘

Past practice
（今の一覧のカード。最後に書いた順）
```

- 上のボタンは、練習の種類を選ぶもの（今の練習画面の上にある 6 つと同じ）。押すと下の説明が替わるだけで、まだ始まらない
- 説明は今の練習画面と同じ並び: 英語の指示・日本語の説明・書き出しの例。お題はまだ決まっていないので、どのお題にも合う文にする（何が見えて、何を書くか）
- 「始める」（Start →）で、その種類の練習画面へ移ってお題が出る
- 選んだ種類はブラウザに覚え、次に開いたときも選んである。最初は「パラグラフ全体」
- 一覧のカードは今のまま。右上の「次のお題 →」は、開始ボタンと重なるのでなくす
- この画面を開いたり種類を選んだりしただけでは、AI を呼ばない

### 説明の文

| 種類 | 英語の指示 | 日本語の説明 | 書き出しの例 |
|---|---|---|---|
| パラグラフ全体 | Write a whole paragraph, one sentence at a time. | topic sentence を見せます。サポート → detail → 2 つ目のサポート → detail → 結論の順に、1 文ずつ書きます。途中でやめても、続きから書けます。 | First, … |
| Topic sentence | Write a topic sentence for a paragraph. | サポートと detail を 2 組見せます。全部をまとめて、何についてのパラグラフかを広く言う 1 文を書きます。 | There are several … / … has several … |
| 2nd topic sentence | Write the topic sentence for Paragraph 2. | パラグラフ 1 と、パラグラフ 2 のサポートを見せます。パラグラフ 1 とつなげて、パラグラフ 2 で何を言うかを広く言う 1 文を書きます。 | Despite … , / While … , / In addition to … , |
| Support | Write one supporting sentence for a topic sentence. | topic sentence を見せます。それを支える点を 1 つ、広く言える 1 文で書きます。具体的な例や体験は要りません。 | First, … |
| Detail | Write a detail for a supporting sentence. | topic sentence とサポートを 1 つ見せます。そのサポートを、例や自分の体験で具体的にします。1〜2 文で大丈夫です。 | For example, … |
| Conclusion | Write a concluding sentence. | 結論より前の全文を見せます。全体を別の言葉でまとめる 1 文を書きます。新しい点は足しません。 | In conclusion, … |

### 練習画面

- 上の 6 つのボタンはなくし、「← 練習の一覧」と今の種類の名前にする（種類を選ぶ所は入口だけにする）
- お題・その下の指示・書く欄・返事は今のまま
- 「次のお題 →」は今のまま、入口に戻らずに同じ種類の次のお題へ進む（続けて練習できるように）

## URL

| URL | 今 | 変えた後 |
|---|---|---|
| `#/practice` | パラグラフ全体の練習 | **入口（種類の選択と一覧）** |
| `#/practice/whole` | なし | パラグラフ全体の練習 |
| `#/practice/topic` など 5 つ・`#/practice/<番号>` | 練習・書いたもの | 同じ |
| `#/practice/list` | 一覧 | 入口として開く（前の URL を残す） |

## 作り方

1. **共有**: `src/shared/route.ts`（上の表。ルートの名前は `practice-list` → `practice-home`）、`src/shared/practice.ts`（説明の文 `modeIntro`。今の指示 `guideOf` の隣に置く）
2. **画面**: `views/practice-list.ts` を `views/practice-home.ts` にして、上に選ぶ所・説明・開始ボタンを足す。`views/practice.ts` は上のボタンを外す。ヘッダのリンクは `#/practice` のままで入口になる。i18n・CSS
3. **確認と記録**: `CLAUDE.md`・`DONE.md`、本番のサーバへの反映

## 影響範囲

画面と URL だけ。API・DB・AI のプロンプト・溜めてあるお題・書いたもの・書きかけは変わらない。

## テスト方針

- 自動テスト: URL の読み取りと往復（`#/practice/list` も）、6 つの種類すべてに説明があること
- 画面（ヘッドレスの Chrome・別の DB）: ヘッダの「練習」→ 種類を選ぶ → 説明が替わる → 始める → 書く → 次のお題 → 「← 練習の一覧」。開き直しても選んだ種類が残ること。入口を開いただけでは AI を呼ばないこと。練習したものがまだ無いとき
