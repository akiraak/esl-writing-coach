# 街のサポートと detail の数を、授業に合わせて必須にする

2026-12-30 ユーザー:「授業では１パラグラフならサポートを３個、２パラグラフならそれぞれに２個入れるように指定された」→「授業の数に合わせて必須にする」

## 目的・背景

2・3 部屋の家は、1 部屋に 1 文足すだけで仕上げに進めた。足した文は全部 `D` で、サポート（S）と detail（D）の区別も無かった。
ほかの大学の ESL の教材でも、1 パラグラフならサポート 3 つ（[Saint Michael's](https://academics.smcvt.edu/cbauer-ramazani/IEP/writ/paragraph_form.htm)・[Hancock](https://www.hancockcollege.edu/writing/documents/Outline%20for%20a%20Paragraph%20Simple%20Form%20-%20Fillable.pdf)）、
エッセイの本論なら 1 パラグラフに 2 つ（[Nashville State](https://human.libretexts.org/Courses/Nashville_State_Community_College/Academic_Writing_for_ESL_Students/03%3A_The_Logical_Order_Essay/3.11%3A_Planning_and_Writing_an_Essay)）〜 3 つ（[Kilgore](https://kilgore.edu/wp-content/uploads/2025/02/Five-Paragraph-Essay-OutlineBlankGus.pdf)）が型になっている。

## 対応方針

| 家 | 仕上げに要るもの |
|---|---|
| ワンルーム（本論 1 つ） | サポート（コーナー）3 つ、どれにも detail 1 つ以上 |
| 2 部屋・3 部屋 | どの部屋にもサポート 2 つ、どのサポートにも detail 1 つ |

- 2・3 部屋の家に、サポートの質問カード `support`（もっと聞かせて / Tell me more）を足す。部屋にすぐ置くのはサポートだけ、例・人・数字・だから何？ はサポートの下に置く
- 自分の質問の答えは、2・3 部屋ではサポートになる（部屋ができてすぐ予想する質問なので）
- 1 部屋に入るのは 4 文まで（家具の置き場の数）。サポート 2 + detail 2 でちょうど
- 札は置かれた場所で決める: 部屋のすぐ下 = `S1`・`S2`、その下 = `D1`・`D2`
- 足りないものは `あと: 部屋 1 に S2` のように上の帯に出し、手札の 1 枚は必ずそれにする
- **前の決まりで書いた家は、読むときに直す**（記録は書き換えない）: 部屋にすぐ置いてあった例などは、前のサポートに detail が無ければその detail、あればサポートとして読む。エッセイの文の順は変えない

## 影響範囲

`src/shared/house.ts`・`src/ai/house.ts`（サポートの説明）・`src/browser/views/house.ts`・`house-parts.ts`・`src/shared/diorama.ts`・`town-layout.ts`・`src/shared/i18n/`・`web/style.css`。DB の形と API は変えない。

## テスト方針

- でたらめに建てた家（3 つの大きさ）で、行き止まりが無いこと・仕上げのときに数がそろっていること・文の数
- 前の決まりで書いた家: 読み替えの後もエッセイの順が同じで、最後まで建てられること（本番の家 4 と同じ形を含む）
- 型・Biome・全テスト・ビルド、Chromium で画面、本物の AI でサポートの質問と返事

## Phase

- [x] Phase 1: 決まりとテスト
- [x] Phase 2: 画面・文言・AI の説明
- [x] Phase 3: 画面と本物の AI で確認

## 結果（2026-12-30）

- 決まりは `src/shared/house.ts`: `neededSlots`（足りないものを先に要る順に）・`nextNeeded`（上の帯に出す 1 つ）・`nestDetails`（前の家の読み替え）。仕上げに進めるのは `neededSlots` が空のとき
- 文の数（看板と仕上げの 3 文を含む）: ワンルーム 11〜16、2 部屋 14〜16、3 部屋 19〜21。でたらめに建てた 600 軒ずつで、行き止まり 0・数がいつもそろうことをテストで確かめている
- サポートの所に例や数字だけを書いたときは、建てたうえで、先生がサポートには何を書くとよいかを添える
- 一度答えた質問は、2 つ目の理由やサポートでもう一度出さない。ほかに出せるカードが無いときは「ほかの質問」を出さない
- 「自分の質問」のカードは新しい部屋の 1 枚だけにした（2 枚出すと 3 部屋の家で箱が 2 段に崩れるため）
- 本物の AI: サポート・detail・2 つ目のサポートの質問が文に合わせて出ること、仕上げと言い返しまで通ることを、使い捨ての DB で確かめた
