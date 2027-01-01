# esl-writing-coach

ESL（英語を第二言語として学ぶ）の授業で課されるパラグラフ（英語の段落）ライティングを、学びながら書くためのツール。

## 前提

- **自分専用**: マルチユーザー・認証・一般公開は想定しない
- **PC 専用**: デスクトップブラウザでの利用のみを想定する。モバイル・タブレット対応（レスポンシブ、タッチ操作）は行わない
- **動かす場所は 2 つ**: 自分の PC（ローカルだけ・ログインなし）と、自宅サーバ g3plus（`https://eslwriting.chobi.me/`。Cloudflare Access の Google ログインと、アプリの中の JWT の検証で、**自分だけ**が開ける）。
  2026-12-29 決定（`docs/plans/archive/publish-g3plus.md`。それまでは「公開サーバには置かない」だった）。どちらになるかは環境変数で決まる（契約は `docs/specs/deploy-g3plus.md`）。**認証なしで公開しない**。2 つの DB は別々で、同期しない
- 2026-11-07 にゼロから作り直しを開始した。旧実装（Express + 素の JS + SQLite）は commit `5938c9d` 以前の git 履歴から参照できるが、構成は引き継がない前提で再設計する

## アプリの内容

2026-11-08 に決定（経緯は `docs/plans/archive/app-features.md`）。

### 書く流れ

1 つの課題につき 1 つの文章を作る。もとは **1 パラグラフの opinion paragraph** だけだったが、2026-12-04 から **複数のパラグラフの文章**も書ける
（課題のパラグラフ数が 2 以上のとき。下の「複数のパラグラフの文章」）。文章は次の 3 段階で書き、どの段階にもいつでも戻れる。

| 段階 | やること | 言語 |
|---|---|---|
| 1. 課題 | テーマ（自分で決める）と、課題の条件（語数・文数・パラグラフ数の指定、構成や表現の条件）を入力する | 条件は日本語でも可 |
| 2. アウトライン | マインドマップの上でアイデアを出しながら骨組みを作る。項目に役割（意見 = TS / 理由 = S / 例・詳細 = D / 結論 = CS。複数のパラグラフの文章ではパラグラフ = P も）を自分で付ける。役割の無い項目はメモ | 日本語可 |
| 3. 下書き・推敲 | 英語でタイトル（1 行）と本文を書いて直す | **英語のみ** |

2026-11-09、アイデア（自由テキストのメモ）の段階をなくし、最初からアウトラインを作るようにした（メモとマップに繋がりが無く、最終の目的はアウトラインのため。`docs/plans/archive/ideas-outline.md`）。
旧 URL の `#/p/<id>/ideas` はアウトラインとして開く。

### 複数のパラグラフの文章

2026-12-04 に対応（`docs/plans/archive/multi-paragraph-essay.md`。実物の課題「パラグラフを 2 つ。1 つのパラグラフにサポートと detail を 2 つずつ」を見て決めた）。
形式で変わるのは、型のチェック・画面の呼び方・マップの中心の置き方・AI の前置きと「見ること」。**アウトラインの役割の読み方は形式によらず同じ**（下の「アウトラインの項目の役割」）。

- **形式は課題の「パラグラフ数」で決める**（`src/shared/assignment.ts` の `isMultiParagraph`）: 指定の上限（無ければ下限）が 2 以上なら複数のパラグラフの文章。指定なし・1 なら 1 パラグラフ。
  アウトラインの形からの自動判定はしない（書いている途中で判定が揺れるため）
- **パラグラフは、役割「P」を付けた項目**（名前。本文にはならない）。その下（子孫）の役割つきの項目が、そのパラグラフに属する（下の「アウトラインの項目の役割」）。
  文章の題は STEP 3 のタイトルの欄に書く（アウトラインに置いてもメモになるだけ）。
  マップは**いつも仮の中心**（名前は課題のテーマ。本文には無い）を置き、中心の子（字下げ 0 の行）を足す・消す・並べ替える・1 段浅くして作る
  （`src/shared/outline.ts` の `parseOutline` と図の操作の `multiRoot`。1 パラグラフの形式では、字下げ 0 の行が 1 つならその行が中心で、中心の隣は作れない）
  - 役割の内部の名前と色は変えない（`reason` = サポート = 緑、`example` = detail = 橙）。画面の呼び方だけ、複数のパラグラフの文章と、`P` を付けた項目のあるアウトライン
    （`usesClassTerms`）では `TOPIC SENTENCE` / `SUPPORT 1` / `DETAIL` / `CONCLUSION`（opinion paragraph では `OPINION` / `REASON 1` / `EXAMPLE`）
- **型のチェック**（`src/shared/outline-checks.ts`。数えるのは役割を付けた項目だけ）: パラグラフ（`P`）の数が課題の指定どおり／どのパラグラフにも topic sentence／どのパラグラフにもサポートが 2〜3 つ／
  どのサポートにも detail（サポートのすぐ後ろ）／**最後のパラグラフ**に結論（ほかのパラグラフには求めない）。足りないときはどのパラグラフかを出す
- **下書き**: **パラグラフの区切りは空行**（`src/shared/counting.ts` の `splitParagraphs`。提出用のファイルの段落と同じ切り方）。課題に指定があればパラグラフ数のメーターを並べる。
  文数はパラグラフごとに数えて足す。右のアウトラインのリストはパラグラフごとに見出し（`PARAGRAPH 1 · 名前`）で区切る。書き出し（.docx・PDF・テキスト）は変えていない
- **AI**（モデル・effort・保存の仕方は同じ。前置きと「見ること」だけを差し替える。`scoringSystem(true)` など）: 「opinion paragraph（1 段落）」と言い切らず、
  どんな文章かは課題のテーマと条件から読み取らせる（課題に無い型は求めない）。採点の観点と配点は同じ（構成の見ること = 各パラグラフの topic sentence・サポートと detail・
  パラグラフどうしのつながり・最後の結論）。採点と「AI に質問」にはパラグラフ数の指定と数えた値も渡す。アウトラインの指摘にはパラグラフ数の指定も送り（保存する入力にも入れ、変われば知らせる）、
  英語で書いたアウトラインでも構成だけを見る（印の読み方は「アウトラインの項目の役割」）。日本語訳は、下書きが複数のパラグラフなら文にパラグラフの番号を持たせて画面で切れ目を出す。
  テーマの候補・理由と例の候補は変えていない（賛成・反対の候補のまま）
- **学習ガイド**: 「構成の解説」の下に「複数のパラグラフの文章」（TS / S1 / D1 / CS の説明と、マップで役割 P / TS / S / D / CS を付ける書き方）、表現集に「パラグラフをつなぐ」。モデル文は足していない（2026-12-04 決定）
- **まだ無いもの**: 序論・本論・結論のパラグラフを持つエッセイ（thesis statement など）。来学期の授業で出てきたら、実物を見て決める（`TODO.md` の「後で」）

### アウトラインの項目の役割

**役割は全部、手で付ける。自動で決めるのは番号だけ**（2026-12-04 ユーザーの決定。`docs/plans/archive/manual-outline-roles.md`）。
同じ日のはじめは、名前（`TS`・`S1` という名前の項目）や字下げの深さ・親の役割から**自動で決めて**いた（`docs/plans/archive/outline-role-marks.md`・`paragraph-item-is-name.md`）が、
思わぬ読み方になることが続いた（`TS` の項目を消したとたんにパラグラフの項目が topic sentence になって下が 1 つずつずれた、など）のでやめた。
1 パラグラフの形式でも、複数のパラグラフの文章でも同じ読み方（`src/shared/outline-roles.ts` の `readOutline`）。

- **保存の形は字下げのテキストのまま**。役割は**名前の頭の印**（`P: 中身` / `TS: 中身` / `S: 中身` / `D: 中身` / `CS: 中身`）。アウトラインを JSON などの木のデータにはしない
  （図の操作・AI に送る本文・引用の照合・「変わっています」の比較・コピーと貼り付けがテキスト前提のため）
- **印は大文字で、`:`（全角の `：` も）が必ず要る**。番号つき（`S1:`）も読むが、書いてある番号は使わない。
  **印の無い項目はメモ**（構成に数えない。`S1` だけの項目・`Example: …`・「結論」で始まる項目も、メモ）。深さ・親・名前からは役割を決めない
- **パラグラフ = `P` を付けた項目**（名前）。その下（子孫）の役割つきの項目が、そのパラグラフに属する（いちばん近い `P` の祖先）。字下げ 0 でなくてよい。
  どの `P` の下にも無い役割つきの項目は「パラグラフの外」（`loose`。**1 パラグラフの課題では `P` を付けなくてよい**ので、これが全部）
- **番号は自動**: `P` は並び順、`S` はパラグラフの中（パラグラフの外はその中）の並び順、`D` はすぐ前の `S` の番号。
  detail はサポートの子に置いても、隣に並べてもよい（型のチェックは「サポートのすぐ後ろの役割つきの項目が detail か」を見る。間のメモは数えない）
- **マップ**（`src/browser/map.ts`）: 役割を付けた項目にバッジ（`P1` / `TS` / `S1` / `D1` / `CS`）を役割の色で出す。**メモはバッジなしで薄い字・点線の枠**。
  印は名前に出さず、**名前の編集は中身だけ**を書き換える（`renameContent`。名前の欄に `S: 中身` と打てば、その役割になる）。
  役割はツールバーの「役割」の `P` `TS` `S` `D` `CS` `メモ`（今の役割を押した形で示す）か **Alt+1〜5**（P / TS / S / D / CS の順）、**Alt+0** で外す
  （`setRole`。付けてある役割をもう一度選んでも外れる）。本文にある項目ならどれにも付けられる（1 パラグラフの形式の中心にも）。仮の中心には付けられない。
  足した項目（Tab・Enter）には役割は付かない（メモ）
- **早見**（アウトラインの画面）: 「役割は自分で付ける」と、印と名前（1 パラグラフの課題では `P` は出さない）・「役割なし = メモ」
- **前からあるアウトラインは変換しない**（2026-12-04 ユーザーの決定。深さで書いたもの・タグだけの項目 `S1` の子に中身を書いたものは、全部メモとして読まれる。
  必要になったら手で付ける。タグだけの項目は、中身を Alt+← で 1 段浅くして役割を付け、空になったタグの項目を消す）
- **AI**: アウトラインの指摘と AI案への質問のシステムプロンプトで、どちらの形式でも印の読み方を伝える（`src/ai/outline-review.ts` の `SINGLE_OUTLINE_RULES`・`MULTI_OUTLINE_RULES`）。
  印の無い項目（メモ）は指摘の対象にせず、役割の付いた項目が 1 つも無ければ、まず役割を付けるよう全体の一言で伝えさせる

### 最初に作るもの（MVP）

**AI の機能は極力入れない**。AI は後から足していく。

- **一覧画面**: パラグラフの一覧（テーマ・更新日）、新規作成、削除
- **課題の入力**: テーマ、語数・文数・パラグラフ数の指定、構成や表現の条件
- **アウトライン（マインドマップ）**: daily-note のマップ機能を移植する。正は字下げのテキストで、図はその見え方（座標は保存しない）。移植元は daily-note の `src/editor/outline.ts`・`src/editor/mindmap-layout.ts`・`src/browser/map.ts`（移植済み。移植先は `src/shared/outline.ts`・`src/shared/mindmap-layout.ts`・`src/browser/map.ts`）
  - **選んでいる項目に合わせた問い**（2026-11-09。AI なし。`src/shared/outline-prompts.ts`）: マップの上に、選んでいる項目の役割（付けた役割。無ければ「メモ」）と「この項目に書くこと」「次に → すること」を 1 行で出す（例: 理由で例が無ければ「たとえば？ 理由のすぐ後ろ（子か隣）に例を足して、役割「D」を付ける」。メモなら役割の付け方）。全体で足りないものは型のチェックが受け持つ
- **下書きエディタ**: 語数・文数を常に表示し、課題の指定に足りない／超えたことが分かるようにする。アウトラインを並べて見ながら書ける（図ではなく、構成の役割の色で並べたリスト。並ぶのは役割を付けた項目だけで、メモは出さない）
  - 本文の欄は画面の下いっぱいまで使い、daily-note と同じく紙のノートのような横罫を背景に敷く（2026-11-11。`docs/plans/archive/draft-paper.md`）。罫線の間隔は 1 行の高さ（33px の整数）と同じで、本文と一緒にスクロールする（Firefox は `draft.ts` の `followRules` で追従）
  - 数え方（2026-11-08。`src/shared/counting.ts`）: 語 = 英字・数字のひと続き（`don't`・`well-known`・`3.5`・`50,000` は 1 語）。文 = `.`・`!`・`?` のあとに空白か終わり。`Mr.` などの敬称は終わりにせず、`etc.`・`e.g.` などは次が大文字か終わりのときだけ。句点の無い最後の文も 1 文。パラグラフ = 空行で区切った塊（文はパラグラフごとに数えて足す。2026-12-04）。日本語が混じっていれば注意を出す
  - **役割**（`src/shared/outline-roles.ts`）: 項目に付けた役割（TS / S / D / CS）で決まる（「アウトラインの項目の役割」）。2026-11-08 〜 12-04 は深さから決めていた（中心 = Topic sentence、子 = Reason、孫より深いもの = Example、最後の子が「結論」で始まれば結論）が、やめた
- **タイトル**（2026-11-12。`docs/plans/archive/draft-title.md`）: STEP 3 の本文の欄の上に 1 行の「タイトル」の欄。**下書きの本文とは別の項目**として保存する
  （DB では段階と同じ `stages` の行 `title`。`rev`・競合・自動保存も段階と同じ。`src/shared/types.ts` の `DOCS` = 3 つの段階 + `title`）
  - 語数・文数には数えない。一覧の進み具合・タイルの状態の行にも数えない（保存の印は下書きのタイルに出す）。日本語が混じっていれば注意を出す
  - 書き出しでは提出用のファイルの中央のタイトルと、プレーンテキストの 1 行目になる。**課題のテーマはファイルに出さない**（テーマは日本語で書くこともあるため）
  - AI にも渡す: AI に質問（タイトルについて聞ける）・採点（綴りの誤りと指摘の対象。点数は本文で付ける）・日本語訳（最初にタイトルの訳）。
    採点・日本語訳の「変わっています」の知らせはタイトルが変わっても出す
- **自動保存**: 打ち終わって数秒で保存する。`rev` が合わなければ止めて知らせる（「データ保存」の節）
- **書き出し**: 下書きを**プレーンテキスト**で書き出す。ヘッダの「書き出し」と STEP 3 の右の列（アウトラインのリストの下）の「書き出し →」から開くダイアログで確かめてから「テキストをコピー」か「.txt で保存」（名前はパラグラフの id）。手元の最新（未保存の分も含む）を、末尾の空白・空行を落として改行 1 つで終える。タイトルがあれば 1 行目に入れ、1 行空けて本文（`src/shared/export.ts`）。本文はサーバへ送らない
- **学習ガイド**: 書いている途中でも横に開ける（編集画面ではヘッダの「学習ガイド」で右から引き出しで重ねて開く。「画面構成」）
  - 構成の解説: opinion paragraph の型（topic sentence / reasons / examples / concluding sentence）
  - モデル文: 構成ごとに色分けしたお手本のパラグラフ。題材はモックと同じ「High school students should have part-time jobs」で、英文は Claude が書いた 1 本（2026-11-08 決定）。そのモデル文のアウトライン（STEP 2 の見本）と書き方のポイントも添える
  - 表現集: 意見・理由・例・結論を述べる定型表現と transition words（日本語の意味つき）

### 後で足すもの

- **AI の採点と指摘**: 「採点する」ボタンで実行する（自動では走らせない）。アプリ内の固定基準で 100 点満点を付け、観点ごとの内訳も出す。指摘には観点ラベル・ヒント・**修正例の英文**を付ける（2026-11-11 ユーザーの決定。それまでは直した文を出さなかった。`docs/plans/archive/scoring-fix-sentences.md`。引用を直した英文で、引用の無い指摘は足す文の例か空。段落全体の書き直しは出さない）。**綴りの誤り（誤字）は指摘に 1 つずつ挙げず、「綴りの誤り」としてまとめて全部出す**（本文の綴り → 正しい綴り。2026-11-11。`docs/plans/archive/scoring-spellings.md`。本文に語として無い綴りは消す `dropUnknownSpellings`。振り返りには出さない）。本文に日本語が混じっていれば指摘する。結果は最新の 1 回分だけを持つ
  - 固定基準: 構成 30 / 内容 25 / 文法 20（綴りもここで見る） / 語彙・表現 15 / 課題の条件 10（観点ごとに見ることは `src/ai/scoring.ts` のプロンプト。合計はアプリが足す）
  - 実装（2026-11-08。`docs/plans/archive/ai-scoring.md`）: 編集画面の右ペイン（AI）の「採点」のカード（STEP 3 で上に出る）。モデルは `claude-opus-5-5`・effort `high`（呼び方は「技術スタック」の「AI」）。
    押したら手元の未保存を保存し終えてから、サーバが保存されている下書きと課題を読んで採点し、DB の `feedbacks` に書く（採点した本文も入れ、後で本文が変わったら知らせる）。
    送るのは下書き・課題・アプリが数えた語数と文数だけ（アイデア・アウトラインは送らない）。AI が使えなければ AI の機能だけ使えない
    **指摘の引用が本文に無ければ消す**（引用は直す前の文として修正例と並べるので、AI が直した形で引用したものは出さない。ヒントと修正例は残す。`dropUnquotable`）
- **AI のアイデア出し**: テーマ候補、理由・例の候補を出す。アウトラインへは自動で書き込まない
  - 実装（2026-11-08。`docs/plans/archive/ai-ideas.md`）: 編集画面の右ペイン（AI）の「テーマの候補」「理由・例の候補」のカード（STEP 1 で上に出る。理由・例は STEP 2 でも）。テーマの候補は分野・キーワード（任意）から英語の問いと日本語訳（「課題のテーマにする」で書き換え）。
    理由・例の候補は課題のテーマと条件から、賛成・反対それぞれ理由 3 つと例を**日本語で**（英文は出さない）。
    **「マップに足す」**（2026-12-30。`docs/plans/archive/add-ideas-to-map.md`。`src/shared/outline-ideas.ts`）: STEP 2 を開いているときだけ、理由ごとに押せる。理由を 1 項目、例をその子として**メモで**入れる（役割は手で付ける決まりのため）。
    入る所は、選んでいる項目のパラグラフ（`P`）の子、無ければ中心の子で、結論（`CS`）があればその前。マップが空なら意見を中心に書いてから（複数のパラグラフの文章では書かない）。Ctrl+Z で戻せる。
    押したときだけ呼ぶ。送るのは分野・キーワード、テーマと条件だけ。モデルは採点と同じで effort `medium`
- **`.docx` / PDF の書き出し**と体裁（2026-11-08 実装。`docs/plans/archive/docx-pdf-export.md`）: 書き出しのダイアログの「提出用のファイル」。
  体裁は A4・余白 1 インチ・Times New Roman 12pt・行間 2 行、左上に名前・クラス・日付（入れたものだけ。名前とクラスはブラウザに覚える）、1 行空けて STEP 3 のタイトルを中央のタイトル（空なら出さない。2026-11-12 まではテーマを出していた）、段落の頭を 0.5 インチ下げる（`src/shared/document.ts`）。
  .docx はブラウザの中で最小の OOXML を無圧縮 ZIP に詰めて作る（ライブラリなし。`src/shared/docx.ts`）。フォントと行間は文書の既定に加えて段落・文字ごとにも書く（2026-11-12。既定だけだと開くアプリによっては読まれないため）。PDF はブラウザの印刷（「PDF に保存」。`src/browser/print.ts` と印刷の CSS）
- **間違いの振り返り**: 全パラグラフの最新の指摘・点数を観点別に集める
  - 実装（2026-11-08。`docs/plans/archive/review.md`）: `#/review`（ヘッダの「振り返り」）。採点したパラグラフの数・合計の平均・観点ごとの平均と「伸ばしたいところ」（満点に対する割合がいちばん低い観点）・
    点数の推移（採点した日の古い順の表）・よくする間違い（観点ごとの指摘）。`GET /api/review` が採点のあるパラグラフの採点を DB から読み、集計はブラウザ（`src/shared/review.ts`）
- **アウトライン段階での AI の指摘**（2026-11-08。`docs/plans/archive/outline-ai-feedback.md`）: 2 段。
  (1) 型のチェック（AI なし）: アウトラインの画面に意見（TS）が 1 つ／理由（S）が 2〜3 つ／どの理由にも例（D）／結論（CS）を ✓ / ! で出し（数えるのは役割を付けた項目だけ）、マップを直すたびに更新（`src/shared/outline-checks.ts`。複数のパラグラフの文章のチェックは「複数のパラグラフの文章」）。
  (2) AI の指摘: 右ペイン（AI）の「アウトラインの指摘」のカード（STEP 2 で上に出る）の「アウトラインを見てもらう」。テーマ・条件・アウトラインを送り、全体の一言と指摘（引用・ヒント）を日本語で。直した項目は出さず、アウトラインに無い引用は消す
- **AI案を残す**（2026-11-11。`docs/plans/archive/keep-ai-ideas.md`・`docs/plans/archive/sqlite-storage.md`）: AI案の 3 つ（右ペインのカード。テーマの候補・理由と例の候補・アウトラインの指摘）は、
  `/api/ai/*` に `id` を付けて呼び、**AI の呼び出しが終わったらサーバがパラグラフごとに最新の 1 回分を DB に書く**（画面を離れていても残る）。開いたら `GET /api/paragraphs/:id/ai` で描き直し、
  出したときの入力（テーマ・条件・アウトライン）と今が違えば知らせる（`isIdeasStale`・`isOutlineReviewStale`）。呼び出し中に画面を離れて戻ったときは、ブラウザのメモリに持った Promise の終わりを待って描く（`src/browser/ideas-pane.ts`）
- **AI案に質問する**（2026-11-11。`docs/plans/archive/ai-followup-questions.md`）: AI案の 3 つのカードの結果の下に質問の欄（`src/browser/ai-questions.ts`）。返ってきた結果について日本語で聞ける（Ctrl+Enter でも送れる）
  - 答えは**日本語で、英文・直した項目・書き換えた案は出さない**（「英語で書いて」と頼まれても断ってヒントで答える）。テーマの候補への質問だけ、問いの英単語の意味の説明に短い語句は使ってよい。
    長さは字数ではなく形で決めさせる（本文 2〜4 文・箇条書き 3 つまで・最初の 1 文で答える。上限 800 字。プロンプトは `src/ai/questions.ts`）
  - 送るのは、その種類の保存してある結果と出したときの入力・それまでの質問と答え・今回の質問（**サーバが DB から読んで組む**。下書きは送らない）。モデルは AI案と同じで effort `medium`
  - 続けて聞ける（前のやりとりも送る）。1 つの AI案に **10 回まで**。質問と答えは DB の `ai_questions` に残し、**AI案を出し直すとその種類の質問は消える**。
    答えを待つ間に AI案が出し直されたら、話がずれるので残さず 409 `result_changed`。呼び出し中に画面を離れて戻ると「答えています…」の続きから出る
- **AI に質問**（2026-11-11。`docs/plans/archive/draft-chat.md`）: 右ペイン（AI）の「AI に質問」のカード（STEP 3 でいちばん上。`src/browser/draft-chat-pane.ts`）。下書きを書いている途中に、語・文法・表現・自分の下書き・書き方について日本語で自由に聞ける
  - 答えは日本語で短く（本文 2〜4 文・箇条書き 3 つまで。目安 800 字、4000 字を超えたら受け取らない）。**英語は制限しない: 直した文・書き換えた文・例文も出る**（2026-11-11 ユーザーの決定）。
    AI案・AI案への質問の「直した文は出さない」は変えない（英文を出すのは、この「AI に質問」と採点の修正例だけ）。頼まれていないのに下書き全体を書き直したりはしない（プロンプトは `src/ai/draft-chat.ts`）
  - 送るのは、保存されている下書き・課題・アプリが数えた語数と文数・それまでの質問と答え・今回の質問（**サーバが DB から読んで組む**。押したら手元の未保存を保存し終えてから。アウトライン・AI案は送らない）。下書きが空でも聞ける。モデルは AI案と同じで effort `medium`
  - 続けて聞ける。前のやりとりは**本物の会話（user / assistant の順のメッセージ）として渡す**（2026-11-11。`docs/plans/archive/draft-chat-history.md`。1 つのメッセージに資料として並べていたときは、「その英文で良い？」を直前の答えではなく下書きのこととして読んでしまった。課題と下書きは最初のメッセージに付ける。`buildDraftChatMessages`）。**30 回まで**。DB の `draft_questions` に残し、「はじめから」（確認つき）で消して聞き直せる。答えを待つ間にやりとりが変わったら（はじめからにした・別のタブで聞いた）残さず 409 `chat_changed`。
    質問の欄は AI案への質問と同じ部品（`src/browser/ai-questions.ts` の `createQuestionBoxWith` で送り先・上限・文言を差し替える）
- **下書きの日本語訳**（2026-11-11。`docs/plans/archive/draft-translation.md`）: STEP 3 の右ペインの「翻訳」のタブの「日本語訳」のカード（`src/browser/translation-pane.ts`）。英語で書いた下書きが、言いたいことのとおりに伝わっているかを確かめる
  - 「日本語に訳す」を押したときだけ訳す（押したら手元の未保存を保存し終えてから、サーバが保存されている下書きを読む）。送るのは下書きだけ。モデルは AI案と同じで effort `medium`
  - **直訳に近い訳**（2026-11-11 ユーザーの決定）: 英語に書いてあるとおりを訳し、誤りを直してから訳さない。意味が取れない文はそう書く（プロンプトは `src/ai/translation.ts`）
  - **文に分けるのはアプリ**（`src/shared/counting.ts` の `splitSentences`。文数の数え方と同じ切り方）。AI は番号ごとの訳を返し、画面は文ごとに「英文（本文そのまま）→ 訳」を番号つきで並べる
  - 最新の 1 回分を DB の `translations` に残す（訳した本文も入れ、後で本文が変わったら知らせる）
- **表現集から下書きへの挿入**（2026-11-08 実装。`docs/plans/archive/insert-phrase.md`）: 学習ガイドの引き出しの表現集の表現を押すと、本文のカーソルの位置に入る（前後の空白は `src/shared/insert.ts`、Ctrl+Z で戻せる）。押せるのは下書き（STEP 3）を開いているときだけで、ほかの段階では見るだけの形。学習ガイド画面では押せない

### エッセイの街

2026-12-29（仕様は `docs/plans/archive/essay-town.md`、10 画面の絵と解説は同じフォルダの `essay-town/screens.html`）。ヘッダの「街」（`#/town` = `src/browser/views/town.ts`、1 軒 `#/town/<番号>` = `views/house.ts`）。
来学期の授業（ELL Lv6）で新しくなりそうな**序論・主張・結論のあるエッセイ**を、住人の質問に英語 1 文ずつ答えて書くゲーム。1 文で家の部分が 1 つ建ち、エッセイ 1 本で家が 1 軒できる。

- **家の部分 = 文の役割**: 看板 = 意見、部屋 = 理由（本論の 1 パラグラフ）、家具 = 例・人・数字、明かり = だから何？、塀と門 = 反対の声と返事、玄関の道とドア = 書き出しと主張、屋根 = 結論。
  大きさは 3 つ（ワンルーム = 3 パラグラフで、理由ごとにコーナー / 2 部屋 = 4 / 3 部屋 = 5。塀を足すと 1 つ増える）
- **進み方**: 大きさ → 意見 → 質問カードを 1 枚選んで答える → 部屋ごとに中身が入ったら仕上げ（書き出し・主張・結論）→ 住人が「こう伝わった」と言い返す → 引っ越し。完成した後も「直す」で部屋に戻って書き直せる（直したら、もう一度読んでもらって引っ越す）。決まりは全部 `src/shared/house.ts` の純関数で、画面とサーバの両方で確かめる。行き止まりが無いことをテストで確かめている
- **先に部屋を選び、その部屋の質問カードだけを出す**（2026-12-31。`docs/plans/archive/room-first-cards.md`）: カードの上のタブ（`TS1 S1 D1 S2 D2` と 1 行。書いた札を塗る。2027-01-01 から部屋の名前は出さず、札 `TS1`・`TS2` が部屋の名前になる。コーナーは `S1 D1`）で部屋（ワンルームはコーナー）か反対の声を選ぶ。
  はじめから足りない部屋を開いておき、そろったら次へ移る（`nextPlace`）。カードは detail 2 枚 + 次のサポート + 自分の質問（`roomHand`）で、1 枚だけなら、はじめから選んで書く欄も開く（カードは出したまま。隠すと「カードが出ない」ように見えた）。札は設計図と同じ `TS` / `S2` / `D2`（`termOf`）。
  その前の「パラグラフごとの箱に全部並べる」形（`card-hierarchy.md`）は、ほかの部屋のカードが混ざるのでやめた
- **サポートと detail の数は授業の指定に合わせて必須**（2026-12-30。`docs/plans/archive/house-support-count.md`）: ワンルーム（本論 1 つ）はサポート = コーナー 3 つ、2・3 部屋はどの部屋にもサポート 2 つ。どのサポートにも detail。そろうまで仕上げに進めない。
  2・3 部屋では、部屋のすぐ下（「もっと聞かせて」のカード）が `S1`・`S2`、その下が `D1`・`D2`（札は `roleOf`・`termOf` が置いた場所で決める）。仕上げの 3 文は `Hook`・`Thesis`・`CS`（主張は部屋の topic sentence と別のものなので `TS` と書かない）。家の絵だけは「Room 1」と `TS1` を並べる
- **住人は読み手、先生は直す人**: 住人（8 人。事情つき）は分かったこと・まだ分からないこと・感想だけを言い、評価しない。直した文・良い所・コツは「先生から」に分ける。部屋ができるたびに、次の質問を自分で予想する（飛ばせる。書いた質問は、答える前ならカードの × で消せる）
- **家の削除**（2026-12-30。`docs/plans/archive/delete-house.md`）: 家の画面のヘッダの「この家を削除」（どの段階でも同じ場所。確認つき）。`houses.skipped_at` に印を付けて隠すだけで、戻すときは SQL で NULL にする。街の家の上には置かない。まだ始めていない住人のお題には出さない（街の「また今度」で飛ばす）
- 練習と同じく、**空欄・お手本・合否・点数・減点に戻さない**。押すだけの問題も入れない（2026-12-29 ユーザー「押すだけは意味がない」）。アプリの画面に解説の文章は入れない
- **AI**: 1 文ごとの返事は 1 回の呼び出し（返事と、文に合わせた次の質問を一緒にもらう）。全部日本語なら、建てずに英単語を 3 つ返す。お題は 10 個ずつ溜め、練習と同じく裏で補充する
- **絵**: 「ジオラマ」。SVG の文字列を純関数で作る（`src/shared/diorama.ts`・`diorama-parts.ts`）。街の色はほかの画面と分け、`style.css` の `.tw` の中だけで使う
- 課題（STEP 1〜3）とは繋がっていない。課題のテーマは「自分のお題」に写して使う

### 練習（topic sentence にサポートを書く）

2026-12-07（`docs/plans/archive/support-practice.md`）。ヘッダの「練習」（入口 `#/practice` = `src/browser/views/practice-home.ts`、練習 `#/practice/whole` など・`#/practice/<番号>` = `views/practice.ts`）。どのパラグラフの課題とも関係しない、独立した画面。
その前の 2 つの形はやめた: 穴埋め（`parts-practice.md`）は「ただのテストでストレス」、身近な問いに自由に書く形（`free-writing-practice.md`）は「ESL っぽくない」（どちらもユーザーの評価）。**空欄・お手本・合否・点数・日記のような問いに戻さない**。選ぶのは「全体か、どのパーツか」だけ（下の「各パーツだけの練習」）。

- **お題は ESL の定番の topic sentence 1 つ**（Living in a big city has several advantages.）と日本語訳。することは「利点を 1 つ挙げて、この文を支える 1 文を書く」のように 1 つに決まっている
- **1 文ずつ書いてパラグラフにする**。次に書く文はアプリが決める（`src/shared/practice.ts` の `nextStep`）: サポート → detail → 2 つ目のサポート → detail → 結論。
  英語の指示・日本語の説明・書き出しの例（`guideOf`）はどちらの UI でも出す。いつやめてもよい。分からない語は日本語のままでよい
- **「書けた」**（Ctrl+Enter でも）で AI が返事をする: 一言・書いた内容を生かして役割ごとに直した英文・覚えておくとよいこと 4 つまで。
  返事のカードでは「書いた文」と「直した文」を並べ、消えた語（赤）と変わった・足した語（緑）に色を付ける（2026-12-08。`src/shared/word-diff.ts`。AI は使わない。`docs/plans/archive/practice-compare.md`）。サポートの所に体験まで書いてあれば、**サポート（広く言う文）と detail（体験）に分け**、次は 2 つ目のサポートへ進む。
  直すのは誤りと役割に合わない所だけ。「分からない」・話がつながらない・前と同じ点のときは、英文を返さずヒントだけを返し、同じ文をもう一度書く
- **お題は AI が 1 回に 10 個作って溜める**。まだ書いていないお題が 3 つ以下になったら裏で補充する（`needsStock`。足りているか・作っている途中かはサーバも見る）。
  AI を「押したときだけ呼ぶ」の例外はこれと街のお題だけ。分野と topic sentence の形（利点・意見・方法・欠点・理由）はアプリが選び（`planPractice`）、最近の 40 個も渡す（飛ばしたお題も含める）
- **各パーツだけの練習**（2026-12-08 ユーザーの要望。`docs/plans/archive/practice-parts.md`）: 入口の「パラグラフ全体 / Topic sentence / 2nd topic sentence / Support / Detail / Conclusion」で選ぶ（`#/practice/whole`・`topic`・`support`・`detail`・`conclusion`）。
  書くのに要る文を見せて（`givenParts`）1 つだけ書き、返事を見たら次のお題へ。Topic sentence の練習では、お題の topic sentence を画面にも AI にも出さない（お手本にしない）。
  お題はこの 4 つと全体で共通に溜める（見せる文 `given` = サポートと detail 2 組も一緒に作る。それが無い前のお題は、全体と Support だけで使う）。Topic sentence の練習だけ後ろから出す（ほかの練習で先に見えないように）
- **2 つ目のパラグラフの topic sentence**（2nd topic sentence。`#/practice/second-topic`。2026-12-08。`docs/plans/archive/second-topic-sentence-practice.md`）: パラグラフ 1 の topic sentence とサポート・パラグラフ 2 のサポートを見せ（detail は出さない）、
  前とつなげてパラグラフ 2 で言うことを示す 1 文を書く。つなぎが無ければ、つなぎの言葉だけを足して直す。お題は 2 つのパラグラフの組（お題の JSON の `pair`）で、**ほかの練習とは別に溜める**（`fitsMode`）。
  関係は 10 個のうち反対の面 6・比べる 2・付け加える 2（`PAIR_PATTERNS`）で、書き出しの例も関係に合わせる。パラグラフ 2 の topic sentence は AI に作らせない
- **入口**（`#/practice`。2026-12-08。`docs/plans/archive/practice-home.md`）: 上の「新しい練習」で種類を選ぶと下に説明（`MODE_INTRO`）が出て、「始める →」で練習の画面へ。選んだだけでは始まらず、AI も呼ばない。選んだ種類はブラウザに覚える（`esl-writing.practice-mode`）。
  種類を選ぶ所はここだけで、練習の画面には「← 練習の一覧」と種類の名前を出す。「次のお題 →」は入口に戻らず、同じ種類の次のお題へ
- **練習したもの**（入口の下。2026-12-08。`docs/plans/archive/practice-list.md`）: 最後に書いた順に、topic sentence と訳・パラグラフの全文（直した英文を役割の色で）・最後に書いた日時・どの練習か・完成か途中か。押すとそのお題の画面（比較と返事・続き）へ
- やりとりは全部残す。AI が失敗しても書いた文は残る。押す前の書きかけはブラウザに覚える（`esl-writing.topic.<番号>`）

### 画面構成

PC の横幅を使う。2026-11-08、デザイン例 4 案から **構成は案 C（ワークブック）、色合いは案 A（ノート）** に決定。
決定版のモックは `docs/plans/archive/design-examples/decided.html`（4 案と比較・経緯は同じフォルダの `README.md`）。

- **一覧画面**: パラグラフのカード（テーマ・更新日・3 段階の進み具合）と「新規作成」。採点したパラグラフのカードには最新の採点の**合計だけ**（`82 / 100`）と採点した日、採点の後に本文かタイトルが変わっていれば「採点後に変更あり」を出す（2026-11-12。観点ごとの点数は出さない。`docs/plans/archive/list-scores.md`）。ヘッダから学習ガイドへ移れる
- **編集画面**: 3 ペイン
  - 左 = 段階のタイル（STEP 1〜3。各段階の状態と「日本語可 / 英語のみ」の印）。中央との境の中央のつまみ（‹ ›。STEP 3 のアウトラインのつまみと同じ形）を押すと左ペインを閉じて中央を広げられる（もう一度押すと開く。開閉はブラウザに覚える。2026-11-11。`docs/plans/archive/left-pane-toggle.md`）
  - 中央 = 選んだ段階の編集欄。一番下に「STEP 2 アウトラインへ →」のような次のステップへのボタン（2026-11-08 要望）。STEP 3 は本文の欄を下いっぱいに使うので、「書き出し →」は本文の右の列のアウトラインのリストの下（2026-11-11）。アウトラインでは上に課題のテーマと条件の帯。下書きでは、上に語数・文数のメーター（課題の指定の幅を示す）と課題の条件、本文（紙のノートのような横罫）の右にアウトラインを**構成の役割の色で並べたリスト**（見るだけ）。本文の欄とリストの境の中央のつまみ（‹ ›）を押すと、リストを右に閉じて本文の欄を右いっぱいまで広げられる（もう一度押すと開く。開閉はブラウザに覚える。閉じている間は右の列の「書き出し →」を出さない。2026-11-11。`docs/plans/archive/draft-outline-toggle.md`・`boundary-handles.md`）
  - 右 = AI（2026-11-11 に見直し。`docs/plans/archive/right-pane-layout.md`。`src/browser/ai-pane.ts`）。タブは無く、「STEP n ○○で使う AI」として**今の段階で使う機能のカードを上に**
    （STEP 1 = テーマの候補・理由と例の候補、STEP 2 = アウトラインの指摘・理由と例の候補、STEP 3 = AI に質問・日本語訳・採点。`src/shared/ai-tools.ts`）、ほかの段階の機能は下の「ほかの段階の AI」に畳んで残す（名前・使う段階・出した日時）。
    **STEP 3 だけはタブ「AI / 翻訳 / 採点」に分ける**（2026-11-11 ユーザーの決定。`aiTabsFor`）: 「AI」=「AI に質問」と下に「ほかの段階の AI」、「翻訳」= 日本語訳、「採点」= 採点。選んだタブは編集画面を開いている間は覚える。STEP 1・2 はタブなし。
    段階を移ってもカードは作り直さず並べ替えるだけ。カードには「送るもの」を出す。AI案への質問は最新の 1 往復だけを出し、前のものは「前の質問（n）」に畳む
  - 右ペインの幅は左端の境をドラッグで 300〜560px（変えられることが分かるよう、境の中央に小さいつまみをいつも出す。2026-11-11。狭い画面では中央が 560px 残るまで上限を下げる）。ダブルクリックで 340px、← → で 20px。ブラウザに覚える（`src/browser/pane-resizer.ts`・`src/shared/side-pane.ts`）
  - **学習ガイドの引き出し**: 学習ガイドの中身はパラグラフにも段階にもよらないので、右ペインのタブにはせずヘッダの「学習ガイド」にまとめた。
    編集画面ではヘッダの「学習ガイド」で右ペインの上に同じ幅で重ねて開く（中央は隠さない。もう一度押すか × で閉じる。「別の画面で開く」で学習ガイド画面へ。`src/browser/guide-pane.ts`）。
    開くタブは段階に合わせる（課題 = 構成、アウトライン = モデル文、下書き = 表現集。おすすめに「●」）。自分で選んだタブはその段階では覚える。一覧・振り返りではヘッダの「学習ガイド」は学習ガイド画面へのリンク
- **学習ガイド画面**: 構成の解説 / モデル文 / 表現集のタブ。編集画面の学習ガイドの引き出しでも同じ中身を開ける
- **マインドマップは「2. アウトライン」の編集でだけ使う**。下書きの横には図を出さない
- **表示の言語**（2026-11-17。`docs/plans/archive/ui-english.md`）: 英語 / 日本語の UI をヘッダの右端の `EN | 日本語` で切り替える。**既定は英語**（ブラウザに覚える `esl-writing.lang`）。
  切り替えると未保存を保存し終えてから今の画面を作り直す（保存できない変更が残っていれば確かめる。ページは読み直さない）
  - 画面の文字は `src/shared/i18n/`（`ja.ts` が元で `Messages` の型を決め、`en.ts` は同じ形。英語の単数・複数は辞書の関数の中）。ブラウザは `src/browser/i18n.ts` の `t()`・`getLang()` で引く。
    共有の純関数で画面の文を返すもの（`summarizeStage`・`meterOf`・`checkOutline`・`outlinePrompt`・`describeCountRange`）は `lang` を受け取る。サーバのエラーは画面がコードから辞書の文にする（`apiErrorText`）
  - **訳すのは画面の文字だけ**。ユーザーが書いたもの・AI の答え（英語 UI でも日本語のまま。`lang="ja"` を付ける）・DB の課題の書式（`- 語数:`）・AI のプロンプトで使う名前（採点の観点 `CRITERIA` の `label`・賛成反対 `STANCE_LABEL`・語数の指定 `describeRange`）は変えない
  - 学習ガイドの解説・書き方のポイント・表現集の見出しは `src/shared/guide.ts` に両方の言語で持つ（`Localized`）。役割の日本語の名前・表現の日本語の意味・モデル文のアウトラインはどちらの UI でも出す
  - 直書きの日本語は `test/i18n.test.ts` が防ぐ（画面のファイルの文字列に日本語が無いこと。言語の切り替えのボタンの「日本語」などの例外はそこに書く）
  - この文書の画面の文言（「」で引いたもの）は日本語 UI のもの
- **AI を待つ間**は、文の前に動く 3 つの点を付ける（2026-12-08。`src/browser/ui.ts` の `working()`。AI でない待ちには付けない）
- **見た目**: 暖色の紙（背景 `#f6f3ec`・カード `#fffdf8`）と深緑の差し色（`#2f6f62`）。英文の本文と見出しは Georgia、画面の文字は system-ui。外部フォントは読まない
- **構成の 4 役割の色**をアプリ全体で通す: Topic sentence = 青 / Reason = 緑 / Example = 橙 / Concluding sentence = 紫（アウトラインのリスト・モデル文・構成の解説で同じ色）

### 履歴

本文などは**最新だけ**を持ち、保存のたびに上書きする。版の履歴は持たない。

## データ保存

**ローカルの SQLite**（`node:sqlite`）に保存し、Dropbox には**毎時のバックアップだけ**を置く（2026-11-11 決定。経緯は `docs/plans/archive/sqlite-storage.md`）。

- 2026-11-08 〜 11-11 は daily-note と同じく Dropbox 上のファイルに保存していたが、読み込みが遅く（一覧 0.5 秒・段階 1 つ 0.5〜0.8 秒）、AI案も残せないので移した（今は数ミリ秒）。
  別の PC では使わない・`outline.txt` を daily-note のマップで開かない、をユーザーに確かめた上で決めた
- 移す前の Dropbox の `/akira/Documents/esl-writing/paragraphs/` はそのまま残してある（アプリは読まない。移し替えのスクリプト `src/scripts/import-dropbox.ts` は git の履歴にある）
- **DB のファイル**: `data/esl-writing.db`（リポジトリの直下。`.gitignore` 済み。`ESL_DB_PATH` で変えられる）。WAL モード。**Dropbox で同期しているフォルダには置かない**（同期中に書くと壊れることがある）
- **表**（`src/paragraphs/database.ts`。版は `meta` の `schema_version`。上げるときは `migrate()` に足す）
  - `paragraphs(id, created_on, created_at, deleted_at)`
  - `stages(paragraph_id, stage, text, version, updated_at)`: 段階（課題・アウトライン・下書き）の本文。段階ごとに 1 行。STEP 3 のタイトルも `stage = 'title'` の 1 行として持つ
  - `feedbacks(paragraph_id, json, updated_at)`: AI の採点の最新の結果（形は `src/shared/feedback.ts`）
  - `ai_results(paragraph_id, kind, json, created_at)`: AI案（`themes` / `ideas` / `outline`）の最新の 1 回分と、出したときの入力（形は `src/shared/ideas.ts` の `SavedAiResults`）
  - `ai_questions(paragraph_id, kind, seq, question, answer, created_at)`: AI案への質問と答え（版 2 で足した。AI案を出し直すとその種類の行を消す）
  - `draft_questions(paragraph_id, seq, question, answer, created_at)`: STEP 3 の「AI に質問」のやりとり（版 3 で足した。「はじめから」でそのパラグラフの行を消す）
  - `translations(paragraph_id, json, updated_at)`: 下書きの日本語訳の最新の結果（版 4 で足した。形は `src/shared/translation.ts`）
  - `practice_topics(id, json, created_at, text, turns_json, written_at, skipped_at, mode)`: 練習のお題とやりとり（版 7 で足した。`mode` は版 8 で足した、どの練習で書いたか。NULL = 全体。`src/paragraphs/practice-store.ts`。パラグラフには属さない。`text` は返事がまだ付いていない文。飛ばしたお題は `skipped_at` の印だけ）
  - `houses(id, topic_json, source, created_at, pending_json, records_json, written_at, finished_at, skipped_at)`: エッセイの街の家（版 9 で足した。`src/paragraphs/house-store.ts`。`records_json` は足すだけの記録で、家の形は `readHouse` が頭から読んで決める）
  - `practice_questions`（版 5）・`writing_prompts`（版 6）: やめた形の練習の記録。残してあるだけで、アプリは読まない
- **競合の判定**: 段階の `rev` は保存のたびに 1 増える `version` の文字列。`rev` が合わなければ上書きせず 409（タブを 2 つ開いて書いたとき）。
  `rev` が null の保存は「まだ無いときだけ作る」
- **削除は印を付けるだけ**（`deleted_at`）。一覧にも読み込みにも出さず、同じ id は使い回さない。戻すときは SQL で `deleted_at` を NULL にする
- **バックアップ**（`src/paragraphs/backup.ts`）: サーバは起動時と 1 時間ごとに、前のバックアップから DB が変わっていれば `VACUUM INTO` で 1 ファイルにして
  Dropbox の **`/akira/Documents/esl-writing/backups/esl-writing-YYYY-MM-DD.db`** に上げる（同じ日は上書き。新しい 30 個を残して古いものは消す）。`npm run db:backup` で今すぐ上げられる。
  Dropbox の設定が無ければバックアップだけ止めて warn を出す
  - 戻すとき: サーバを止め、バックアップを `data/esl-writing.db` に置き換え、`data/esl-writing.db-wal`・`-shm` を消してから起動する
- Dropbox はバックアップのためだけに使う。クライアントは daily-note から移植した `src/dropbox/client.ts`（リフレッシュトークンでアクセストークンを自動更新、`list_folder` は `has_more` を最後まで辿る）。
  Dropbox アプリは **daily-note と共用**（daily-note の `.env` の App key / App secret / リフレッシュトークンを写す。2026-11-08 決定）。トークン類は `.env` に置き、リポジトリに置かない
- 学習ガイドの中身（解説・モデル文・表現集）は固定コンテンツなので、DB ではなくリポジトリに置く（`src/shared/guide.ts`。描き方は `src/browser/guide-content.ts` で、学習ガイド画面と編集画面の学習ガイドの引き出しで共用。中身の食い違いは `test/guide.test.ts` で防ぐ）
- **パラグラフの id**: `作成日-テーマのスラッグ`（英数字以外は `-`、40 文字まで、英字が無ければ `paragraph`、同名は `-2`…）。テーマを後で変えても id は変えない。API から来た id は `YYYY-MM-DD-[a-z0-9-]+` だけ受け付ける（`src/paragraphs/naming.ts`）
- **新規作成はパラグラフと、テーマだけを入れた課題を作る**（ほかの段階の行は作らない）。段階が「無い・空」なら未着手で、一覧の進み具合はこれで判定する
- **課題の書式**（2026-11-08 決定。`src/shared/assignment.ts`。Dropbox の頃の `assignment.md` と同じ Markdown を `stages` の課題の行に入れる）:
  ```markdown
  # Should students wear school uniforms?

  - 語数: 120-150
  - 文数: 8-10

  ## 条件

  理由を 3 つ挙げ、First / Second / Finally を使う。
  ```
  指定は「下限〜上限（片方だけも可）」: `120-150`・`120-`（以上）・`-150`（以下）・`120`（ちょうど）・空（指定なし）。「約 150 語」は自分で幅に直して入れる。
  **パラグラフ数**（2026-12-04）は文数の下に `- パラグラフ数: 2` の行で書く。**指定が無いときは行を書かない**（前からある課題を開いただけで本文が変わらないように）。
  手で書き換えて形が崩れても内容は消さない（読み取れなかった行は条件の先頭に回す）
- **自動保存**（`src/shared/autosave.ts`・`src/browser/stage-editor.ts`）: 打ち終わって 3 秒で保存。保存中に打てば終わってからもう一度。
  **競合（409）を 1 度でも見たら自動保存を止め**、手元の内容は残したまま知らせる（「手元の内容をコピー」「読み直す（手元の変更は捨てる）」）。
  編集画面はパラグラフを開いている間 3 つの段階の自動保存を持ち続け、同じパラグラフの中で段階を移るときは読み直さない（離れる段階は待たずに保存する）。
  **Ctrl+S（Cmd+S）はブラウザの「ページを保存」を出さず**、未保存の分をその場で保存する（2026-11-11。`src/browser/main.ts`）。
  一覧などほかの画面へ移るときは待たずに保存し、新しい画面は**まだ終わっていない保存を全部待ってから**読み込む（古い rev で編集を始めないため）。タブを閉じるときに未保存があれば確認を出す

## 技術スタック

2026-11-08 に決定（経緯は `docs/plans/archive/tech-stack.md`）。**API サーバ + 素の TypeScript の SPA**。

- **サーバ**: Node 22 + TypeScript、`node:http`（フレームワークは使わない）。JSON の API だけを出し、DB の読み書きと Dropbox へのバックアップを受け持つ。束ねたブラウザ用コードと静的ファイルも配る
  - PC では認証を付けないので、`127.0.0.1`（と `::1`）だけで待ち受ける。**公開モード**（`PUBLIC_HOST`・`CF_ACCESS_*` の 4 つがそろったとき）は `0.0.0.0` で待ち受け、公開の名前に来たものは Cloudflare Access の JWT が必須（`src/server/access-jwt.ts`。一部だけなら起動しない）
  - **開く名前は `http://esl-writing.localhost:3016`**（2026-11-08。project-manager の `project-manager.localhost:8200` にならう）。`*.localhost` はブラウザが自分の PC に向けるので設定は要らない。`127.0.0.1:3016` でも開ける
  - **安全チェック**（`src/server/guard.ts`。project-manager の `guard.ts` と同じ考え方）: Host が `127.0.0.1` / `localhost` / `esl-writing.localhost` のこのポートのときだけ受ける（DNS rebinding 対策）、Origin があれば同じオリジンだけ、書き込みは `X-ESL-Request: 1` と JSON が必須。CSP はインラインのスクリプト・スタイルを許さない
  - API（`src/server/api.ts`）: `GET/POST /api/paragraphs`、`DELETE /api/paragraphs/:id`、`GET/PUT /api/paragraphs/:id/stages/:stage`（`:stage` は 3 つの段階と `title`）。保存の競合は 409 `{ error: 'conflict' }`。無いパラグラフは 404 `not_found`。一覧の各項目には課題のテーマ `theme` と最新の採点の要約 `score`（合計・採点した時刻・採点後に変わったか。採点が無ければ null。`src/shared/feedback.ts` の `listScoreOf`）を足す。AI の採点は `GET/POST /api/paragraphs/:id/feedback`、下書きの日本語訳は `GET/POST /api/paragraphs/:id/translation`、アイデア出しは `POST /api/ai/themes`・`POST /api/ai/ideas`、アウトラインの指摘は `POST /api/ai/outline`、保存した AI案（質問と答え、「AI に質問」のやりとり `draftQuestions` も）は `GET /api/paragraphs/:id/ai`、AI案への質問は `POST /api/paragraphs/:id/ai/:kind/questions`（`bad_question`・`no_result`・`too_many_questions` は 400、`result_changed` は 409）、STEP 3 の「AI に質問」は `POST /api/paragraphs/:id/draft/questions`（`bad_question`・`too_many_questions` は 400、`chat_changed` は 409）と `DELETE`（はじめから）（下書きが空 400 `empty_draft`・AI が使えない 503 `ai_not_configured`・拒否 422 `ai_refusal`・AI の呼び出しの失敗 502 `ai_error`）。練習は `GET/POST /api/practice`（お題と書いたもの・少なければお題を補充）、`POST /api/practice/:id/reply`（次の文を保存して AI の返事をもらう。待つ間に書いたものが変わったら 409 `text_changed`、もう書き終わっていれば 409 `already_finished`。どの練習かは `mode` で送る）、`DELETE /api/practice/:id`（まだ書いていないお題を飛ばす。書いたものは 409 `already_written`）。街は `/api/houses`（`src/server/house-api.ts`。一覧は仕様書の「API」）
  - Dropbox のトークン類（バックアップ用）と API キーは `.env` に置き、`node --env-file-if-exists=.env` で読む（daily-note と同じ）。`node:sqlite` の試験段階の警告は `--disable-warning=ExperimentalWarning` で消す（`run-server.sh`・`npm start`・`npm test`）
- **画面**: ブラウザ側の素の TypeScript で描く 1 ページ（一覧・編集・学習ガイドを切り替える）。フレームワークは使わず、esbuild で束ねる
  - 画面の切り替えは URL のハッシュ（`#/` = 一覧、`#/p/<id>/<stage>` = 編集、`#/guide` = 学習ガイド、`#/review` = 振り返り、`#/town`・`#/town/<番号>` = 街と家、`#/practice` = 練習の入口、`#/practice/<種類>`・`#/practice/<番号>` = 練習。`src/shared/route.ts`）。サーバが返すページは `/` だけ
  - DOM は `src/browser/dom.ts` の `h()` で組み、本文などのデータは文字列ノードとして入れる（innerHTML は使わない）
  - 段階の切り替えはページ遷移なしで行う。3 つの段階の `rev` と未保存の状態はブラウザ側で持ち、段階ごとに自動保存する（`src/browser/views/edit.ts`。画面の入口は `View.navigate()` で作り直さずに済むかを聞く）
  - ヘッダの保存の状態は 3 つをまとめて 1 つ出し（競合 > 保存できません > 保存中 > 未保存 > 保存済み）、段階のタイルに段階ごとの状態の行（`src/shared/stage-summary.ts`）と保存の印を出す
- **daily-note から流用するもの**: `src/editor/outline.ts`・`src/editor/mindmap-layout.ts`（DOM を使わない純関数。ここでは `src/shared/` に置き、テストも移した）、`src/browser/map.ts`（素の TS のマップ。綴りの確認・画像の書き出し・AI に送る範囲の知らせ・タッチ操作は外し、`mountMap()` の部品にした。段階を移るたびに作り直すので `document` のリスナは `destroy()` で外す）、`src/dropbox/client.ts`（バックアップに使う）
- **書き直すもの**: 画面の描画と自動保存（daily-note はサーバで HTML を組む方式なので流用しない）
- **テスト**: `node --test`。DOM を使わない部分（アウトライン・語数／文数の数え方・API の入出力など）を node で直接確かめる
- **lint / 整形**: Biome
- **AI**: サーバから、この PC でログイン済みの **Claude Code（`claude -p`）** を呼ぶ（2026-12-06 ユーザーの決定。`docs/plans/archive/claude-code-backend.md`。サブスクリプションの利用枠を、普段の Claude Code と共通で使う）。
  結果は右ペイン（AI）のカードと練習の画面に描く（`src/ai/`。テストは偽の AI・偽の `claude` で、本物は呼ばない）
  - `.env` の `ESL_AI=api` で Anthropic API（`@anthropic-ai/sdk`・`ANTHROPIC_API_KEY`）に戻せる。**このアプリを公開・配布するときは API にする**（自分のログインを他の人に使わせてはいけない）
  - `claude` には道具・MCP・設定・CLAUDE.md を読ませず、本文は標準入力で渡す。**環境変数の `ANTHROPIC_*` は渡さない**（あると API キーの方が使われる）。ログイン情報のファイルには触らない
  - 起動時に `claude --version` が動かなければ AI なしで起動する。ログインが切れた・利用枠を使い切ったときは、呼んだときに理由を画面に出す（ログインし直すのは端末の `claude`）
  - 「AI に質問」の続きの会話は、`<user>`・`<assistant>` で並べた 1 つのメッセージにして渡す（`claudeInput`。API のときは本物の会話）

### コードの置き場所

- `src/config.ts`（環境変数）/ `src/log.ts`（トークンを伏せるログ）/ `src/dropbox/client.ts`（Dropbox API。daily-note から移植）
- `src/ai/`: AI（`scoring.ts` = 採点、`ideas.ts` = アイデア出し・`outline-review.ts` = アウトラインの指摘・`questions.ts` = AI案への質問・`draft-chat.ts` = STEP 3 の「AI に質問」・`translation.ts` = 下書きの日本語訳のプロンプト・出力のスキーマと検証の純関数、`practice.ts` = 練習、`house.ts` = 街、`client.ts` = 機能ごとの呼び出し、`claude-code.ts`・`anthropic-api.ts` = 呼び方（共通の型は `call.ts`）、`errors.ts`）
- `src/paragraphs/`: 保存層。`database.ts`（DB を開く・表）、`store.ts`（一覧・段階の読み書き・作成・削除・採点・AI案。競合は `StageConflictError`）、`naming.ts`、`backup.ts`（Dropbox へのバックアップ）
- `src/server/`: `server.ts`（HTTP サーバ・画面のファイル）、`api.ts`（JSON API）、`house-api.ts`（街の API）、`http.ts`（API の共通の部品）、`guard.ts`（安全チェック・CSP）、`access-jwt.ts`（公開モードのログインの検証）。起動は `src/main.ts`
- `src/shared/`: サーバとブラウザで共有する型と定数（`types.ts`）、画面の切り替え（`route.ts`）、課題の書式（`assignment.ts`）、自動保存（`autosave.ts`）、タイルの状態の行（`stage-summary.ts`）、アウトライン（`outline.ts`・`mindmap-layout.ts`。daily-note から移植）。Node にも DOM にも依存しない
- `src/browser/`: 画面（`main.ts`・`api.ts`・`dom.ts`・`stage-editor.ts`・`ai-pane.ts`（編集画面の右ペイン = AI のカードの並べ方）・`ideas-pane.ts`・`draft-chat-pane.ts`・`translation-pane.ts`・`feedback-pane.ts`（AI のカード）・`ai-questions.ts`（質問の欄）・`guide-pane.ts`（学習ガイドの引き出し）・`pane-resizer.ts`（右ペインの幅）・`map.ts`（マインドマップ）・`views/`）。`tsconfig.web.json` で型チェックし、esbuild で `dist/browser/app.js` に束ねる
- `web/`: `index.html`（外枠）と `style.css`（決定版のデザインの色・フォントを CSS 変数に）
- `src/scripts/`: `db-backup.ts`（今すぐバックアップ）
- `test/`: `node --test`。DB は `:memory:`、Dropbox は偽の `fetch` / 偽のクライアントに差し替え、実 API は叩かない

### 開発コマンド

| コマンド | 内容 |
|---|---|
| `./run-server.sh` | バックグラウンドで起動してシェルに戻る（ビルドが古ければビルドし、ポートを掴んでいる前回のプロセスを止めてから。待ち受けるまで待つ。出力は `logs/server.log`） |
| `./run-server.sh --foreground` | フォアグラウンドで動かす（以前の動き） |
| `./run-server.sh --stop` | 止める |

project-manager の起動コマンド（`projects.yaml` の `app.start`）は `PORT=3016 ./run-server.sh` のまま（2026-11-08 決定。`--foreground` にはしない）。
project-manager はフォアグラウンドで動き続ける前提で回すので、起動するとサーバは動くが、project-manager の画面にはすぐ「サーバが終了しました」と出る（ログは `logs/server.log`）。
| `npm start` | `node dist/main.js`（先に `build` が要る） |
| `npm run build` | `tsc` で `dist/` へ出力 → esbuild で `src/browser/` を `dist/browser/app.js` に束ねる |
| `npm test` | `tsc -p tsconfig.test.json` → `node --test`（`dist-test/`） |
| `npm run typecheck` | 型チェックのみ（`src`・`test`、ブラウザ向けは `tsconfig.web.json`） |
| `npm run lint` / `npm run lint:fix` | Biome |
| `npm run db:backup` | DB を今すぐ Dropbox にバックアップする（変わっていなくても上げる） |

環境変数は `.env.example` を参照。`.env` はコミットしない。DB の場所は `ESL_DB_PATH`（既定 `data/esl-writing.db`）。バックアップ用の Dropbox の 3 つの値は daily-note の `.env` から写す（リフレッシュトークンを取り直すときは daily-note の `npm run dropbox:auth`）。AI は `ESL_AI`（既定 `claude`。`claude` が PATH に無ければ `ESL_CLAUDE_PATH`。`api` なら `ANTHROPIC_API_KEY`）。

## 開発管理画面

タスク・プラン・ファイルの閲覧と編集、Claude Code への依頼は project-manager（`http://127.0.0.1:8200`、`~/project-manager`）で行う。

## タスク管理ルール

- タスクは `TODO.md` で管理する
- タスクが完了したら `TODO.md` から該当項目を削除し、`DONE.md` に移動する
- `DONE.md` には完了日を `YYYY-MM-DD` 形式で付けて記録する
- 新しいタスクが発生したら `TODO.md` の適切なセクションに追加する
- タスクの実施前に `TODO.md` を確認し、優先度の高いものから着手する
- コミット時に `TODO.md` を確認し、実装した機能に対応するタスクがあれば `DONE.md` に移動する

## 作業着手ルール

作業（実装・調査いずれも）を始めるときは、コードに手を入れる前に以下を行う。

1. **プランファイルを作成する**: `docs/plans/<task-name>.md` に実装プラン or 調査プランを作成する
   - 目的・背景、対応方針、影響範囲、テスト方針を最低限記載する
   - 複数 Phase / Step に分かれる場合はファイル内でも Phase / Step を明示する
2. **`TODO.md` に該当項目があるか確認する**
   - 無ければ適切なセクションに追加する
   - 既存項目があれば、その項目に作成したプランファイルへのリンクを追記する（例: `[plan](docs/plans/<task-name>.md)`）
3. **複数 Phase / Step がある場合は `TODO.md` に子タスクとして追加する**
   - 親項目の下にインデントしたチェックボックスで Phase / Step を列挙する
   - Phase / Step が完了するごとにチェックを入れ、全完了で親項目を `DONE.md` に移す
4. **作業完了時の後片付け**
   - 親タスクを `DONE.md` に移動する
   - 対応するプランファイルは `docs/plans/archive/` に移動する
