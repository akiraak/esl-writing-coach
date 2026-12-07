import type { Role } from './outline-roles.js'

/**
 * 学習ガイドの中身（固定コンテンツ。`docs/plans/archive/learning-guide.md`）。純データ。
 * 学習ガイド画面と編集画面の右ペインで同じものを出す（描き方は `src/browser/guide-content.ts`）。
 *
 * 構成の 4 役割の色はアプリ全体で同じ（Topic = 青 / Reason = 緑 / Example = 橙 / Conclusion = 紫）。
 *
 * 画面の言語（英語 / 日本語の UI。`docs/plans/archive/ui-english.md`）で変わる文は `Localized`（解説・書き方のポイント・表現集の見出し）。
 * 学習の中身として、役割の日本語の名前・表現の日本語の意味・モデル文のアウトライン（日本語）はどちらの UI でもそのまま出す（2026-11-17 決定）。
 */

/** 画面の言語ごとの文。 */
export interface Localized {
  en: string
  ja: string
}

export interface StructurePart {
  role: Role
  name: string
  /** 日本語の名前（どちらの UI でも出す）。 */
  ja: string
  description: Localized
}

/** 構成の解説（opinion paragraph の型）。 */
export const STRUCTURE: readonly StructurePart[] = [
  {
    role: 'topic',
    name: 'Topic sentence',
    ja: '意見',
    description: {
      ja: '段落の最初の 1 文。テーマに対する自分の意見をはっきり書く。「賛成か反対か」が読み手にすぐ分かるようにする。',
      en: 'The first sentence of the paragraph. State your opinion on the topic clearly, so the reader knows right away whether you are for or against it.',
    },
  },
  {
    role: 'reason',
    name: 'Reasons',
    ja: '理由',
    description: {
      ja: '意見を支える理由を 2〜3 つ。First, / Second, / Finally, などの transition words で始め、順番を示す。',
      en: 'Two or three reasons that support your opinion. Start them with transition words such as First, / Second, / Finally, to show the order.',
    },
  },
  {
    role: 'example',
    name: 'Examples / Details',
    ja: '例・詳細',
    description: {
      ja: '理由ごとに、具体的な例・数字・体験を 1〜2 文添える。理由だけでは説得力が弱い。',
      en: 'For each reason, add one or two sentences with a concrete example, numbers or a personal experience. A reason alone is not very convincing.',
    },
  },
  {
    role: 'conclusion',
    name: 'Concluding sentence',
    ja: '結論',
    description: {
      ja: '最後の 1 文。topic sentence の意見を別の言葉で言い換えて締める。新しい理由は出さない。',
      en: 'The last sentence. Restate the opinion of your topic sentence in other words to finish. Do not add new reasons.',
    },
  },
]

/** 並び（構成の解説の下の図）。 */
export const FLOW: readonly { role: Role; label: string }[] = [
  { role: 'topic', label: 'Topic' },
  { role: 'reason', label: 'Reason 1' },
  { role: 'example', label: 'Example' },
  { role: 'reason', label: 'Reason 2' },
  { role: 'example', label: 'Example' },
  { role: 'reason', label: 'Reason 3' },
  { role: 'example', label: 'Example' },
  { role: 'conclusion', label: 'Conclusion' },
]

/**
 * 複数のパラグラフの文章（課題のパラグラフ数が 2 以上。2026-12-04。`docs/plans/archive/multi-paragraph-essay.md`）の解説。
 * 構成の解説のタブの下に出す。モデル文は足していない（2026-12-04 決定）。
 */
export interface MultiPart {
  role: Role
  /** マップのバッジに出る印（`TS` / `S1` / `D1` / `CS`。役割は手で付け、番号は自動で振られる。`outline-roles.ts`）。 */
  tag: string
  name: string
  /** 日本語の名前（どちらの UI でも出す）。 */
  ja: string
  description: Localized
}

export const MULTI_INTRO: Localized = {
  ja: '2 つ以上のパラグラフを書く課題では、パラグラフごとに 1 つのことを書く。どのパラグラフも topic sentence で始め、サポートと detail で支える。授業ではパラグラフの中の役割を次の略語で呼ぶ。',
  en: 'When an assignment asks for two or more paragraphs, each paragraph is about one thing. Every paragraph starts with a topic sentence and is backed up by supports and details. In class, the roles inside a paragraph are called by these abbreviations.',
}

/** パラグラフの中の役割と、アウトラインで使うタグ。 */
export const MULTI_PARTS: readonly MultiPart[] = [
  {
    role: 'topic',
    tag: 'TS',
    name: 'Topic sentence',
    ja: 'そのパラグラフで言うこと',
    description: {
      ja: 'パラグラフの最初の 1 文。このパラグラフが何についてかを示す（例: … has several advantages.）。2 つ目からのパラグラフは、前のパラグラフとのつながりも示す。',
      en: 'The first sentence of the paragraph. It shows what the paragraph is about (e.g. … has several advantages.). From the second paragraph on, it also shows the link to the paragraph before.',
    },
  },
  {
    role: 'reason',
    tag: 'S1',
    name: 'Support',
    ja: 'サポート',
    description: {
      ja: 'topic sentence を支える点。1 つのパラグラフに 2〜3 つ（S1・S2 …）。サポートどうしが重ならないようにする。',
      en: 'A point that supports the topic sentence. Two or three in each paragraph (S1, S2 …). Make sure the supports do not overlap.',
    },
  },
  {
    role: 'example',
    tag: 'D1',
    name: 'Detail / Example',
    ja: 'detail・例',
    description: {
      ja: 'サポートのすぐ後ろに続ける、具体的な例・場面・数字（D1 は S1 の、D2 は S2 の detail）。',
      en: 'A concrete example, scene or number that comes right after its support (D1 belongs to S1, D2 to S2).',
    },
  },
  {
    role: 'conclusion',
    tag: 'CS',
    name: 'Concluding sentence',
    ja: '結論',
    description: {
      ja: '最後のパラグラフの終わりの 1 文。文章全体をまとめる。新しい点は出さない。',
      en: 'The last sentence of the last paragraph. It sums up the whole text. Do not add new points.',
    },
  },
]

/** 複数のパラグラフの文章の書き方（このアプリでの作り方も）。 */
export const MULTI_POINTS: readonly Localized[] = [
  {
    ja: 'STEP 1 の「パラグラフ数」に課題の数を入れる（2 以上で、複数のパラグラフの文章として扱う）。',
    en: 'Enter the number of paragraphs from the assignment in STEP 1 (with 2 or more, the piece is treated as a multi-paragraph text).',
  },
  {
    ja: 'アウトラインは、パラグラフの項目を書いて役割「P」を付け、その下に topic sentence・サポート・detail（最後のパラグラフは結論）の項目を足して、役割（TS / S / D / CS）を付ける。役割は項目を選んでマップの下の「役割」か Alt+1〜5 で付け、番号（S1・D1）は自動で振られる。役割を付けない項目はメモになる。',
    en: 'In the outline, write an item for each paragraph and give it the role "P"; under it add items for the topic sentence, supports and details (and the conclusion in the last paragraph) and give them roles (TS / S / D / CS). Set a role by selecting the item and using "Role" below the map or Alt+1–5; the numbers (S1, D1) are assigned automatically. Items without a role are notes.',
  },
  {
    ja: 'パラグラフの並びは TS → S1 → D1 → S2 → D2 の順。サポートと、その detail を続けて書く。',
    en: 'Inside a paragraph the order is TS → S1 → D1 → S2 → D2. Write each support and then its detail.',
  },
  {
    ja: '2 つ目からのパラグラフは、つなぎの言葉で始める（On the other hand, / Despite … / In addition to … など）。',
    en: 'Start the second and later paragraphs with a linking phrase (On the other hand, / Despite … / In addition to …).',
  },
  {
    ja: '下書きでは、パラグラフの間を 1 行空ける（空行で区切った塊を 1 パラグラフと数える）。',
    en: 'In the draft, leave a blank line between paragraphs (each block separated by a blank line counts as one paragraph).',
  },
]

export interface ModelSentence {
  role: Role
  text: string
}

export interface ModelParagraph {
  theme: string
  sentences: readonly ModelSentence[]
  /** このモデル文のアウトライン（STEP 2 で作るものの見本。字下げのテキストで、名前の頭の印が役割。`outline-roles.ts`）。 */
  outline: string
  /** 書き方のポイント。 */
  points: readonly Localized[]
}

/** モデル文（題材はモックと同じ。2026-11-08 決定）。 */
export const MODEL: ModelParagraph = {
  theme: 'Should high school students have part-time jobs?',
  sentences: [
    { role: 'topic', text: 'I believe that high school students should have part-time jobs.' },
    { role: 'reason', text: 'First, working teaches students how to manage money.' },
    {
      role: 'example',
      text: 'For example, when they earn their own money, they start to think carefully before they buy something.',
    },
    { role: 'reason', text: 'Second, a part-time job helps students learn social skills.' },
    {
      role: 'example',
      text: 'At work, they talk with customers and coworkers of different ages, so they learn how to communicate politely.',
    },
    { role: 'reason', text: 'Finally, students can discover what kind of work they enjoy.' },
    { role: 'example', text: 'This experience can help them choose a future career.' },
    {
      role: 'conclusion',
      text: 'For these reasons, I think that having a part-time job is a valuable experience for high school students.',
    },
  ],
  outline: [
    'TS: 高校生はアルバイトをするべきだ',
    '\tS: お金の管理を学べる',
    '\t\tD: 自分で稼ぐと、買う前によく考えるようになる',
    '\tS: 人と接する力が身につく',
    '\t\tD: いろいろな年代の客や同僚と話し、丁寧な話し方を覚える',
    '\tS: どんな仕事が好きか分かる',
    '\t\tD: 将来の仕事を選ぶ助けになる',
    '\tCS: アルバイトは高校生にとって価値のある経験だ',
  ].join('\n'),
  points: [
    {
      ja: '1 文目で意見をはっきり言う（I believe that …）。読み手が最初の 1 文で立場を分かるように。',
      en: 'State your opinion clearly in the first sentence (I believe that …), so the reader knows your position from the start.',
    },
    {
      ja: '理由は First, / Second, / Finally, で始めて、いくつ目の理由かを示す。',
      en: 'Start each reason with First, / Second, / Finally, to show which reason it is.',
    },
    {
      ja: '理由のすぐ後に、その理由の例を 1 文続ける（For example, …）。例の文は理由より具体的に。',
      en: 'Right after each reason, add one sentence with an example (For example, …). Make the example more specific than the reason.',
    },
    {
      ja: '結論は For these reasons, で始め、topic sentence を別の言葉で言い換える（should have part-time jobs → a valuable experience）。',
      en: 'Start the conclusion with For these reasons, and restate the topic sentence in other words (should have part-time jobs → a valuable experience).',
    },
    {
      ja: 'アウトラインの 1 項目がおおよそ 1 文になる。日本語のアウトラインを英語の文に置き換えていく。',
      en: 'Each outline item becomes roughly one sentence. Turn your Japanese outline into English sentences one by one.',
    },
  ],
}

export interface PhraseGroup {
  /** 役割の色（つなぎの言葉は役割に属さないので null）。 */
  role: Role | null
  /** パラグラフをつなぐ表現（つなぎの TS の練習で出す）。 */
  linking?: true
  title: Localized
  /** 表現と日本語の意味（意味はどちらの UI でも日本語）。 */
  phrases: readonly { en: string; ja: string }[]
}

/** 表現集。 */
export const PHRASES: readonly PhraseGroup[] = [
  {
    role: 'topic',
    title: { ja: '意見を述べる', en: 'Stating your opinion' },
    phrases: [
      { en: 'In my opinion,', ja: '私の意見では' },
      { en: 'I believe that', ja: '〜だと思う' },
      { en: 'I strongly feel that', ja: '〜だと強く感じる' },
      { en: 'I agree that', ja: '〜に賛成だ' },
      { en: 'I do not think that', ja: '〜だとは思わない' },
      { en: 'I think that', ja: '〜だと思う' },
      { en: 'From my point of view,', ja: '私の立場から見ると' },
      { en: 'I am convinced that', ja: '〜だと確信している' },
      { en: 'It seems to me that', ja: '私には〜のように思える' },
      { en: 'I disagree with the idea that', ja: '〜という考えに反対だ' },
      { en: 'I am in favor of', ja: '〜に賛成だ（後ろは名詞・-ing）' },
      { en: 'I am against', ja: '〜に反対だ（後ろは名詞・-ing）' },
    ],
  },
  {
    role: 'reason',
    title: { ja: '理由を並べる', en: 'Listing reasons' },
    phrases: [
      { en: 'First,', ja: 'まず' },
      { en: 'Second,', ja: '次に' },
      { en: 'Finally,', ja: '最後に' },
      { en: 'One reason is that', ja: '理由の 1 つは' },
      { en: 'Another reason is that', ja: 'もう 1 つの理由は' },
      { en: 'The main reason is that', ja: 'いちばんの理由は' },
      { en: 'First of all,', ja: 'まず第一に' },
      { en: 'To begin with,', ja: 'はじめに' },
      { en: 'Third,', ja: '3 つ目に' },
      { en: 'Next,', ja: '次に' },
      { en: 'Most importantly,', ja: 'いちばん大事なのは' },
      { en: 'This is because', ja: 'これは〜だからだ' },
      { en: 'because', ja: '〜なので' },
      { en: 'The first reason is that', ja: '1 つ目の理由は' },
    ],
  },
  {
    role: 'example',
    title: { ja: '例を挙げる', en: 'Giving examples' },
    phrases: [
      { en: 'For example,', ja: 'たとえば' },
      { en: 'For instance,', ja: 'たとえば' },
      { en: 'In fact,', ja: '実際に' },
      { en: 'such as', ja: '〜のような' },
      { en: 'In my case,', ja: '私の場合' },
      { en: 'like', ja: '〜のような（くだけた言い方）' },
      { en: 'To give an example,', ja: '例を挙げると' },
      { en: 'A good example of this is', ja: 'このよい例は' },
      { en: 'In my experience,', ja: '私の経験では' },
      { en: 'When I was', ja: '私が〜だったとき' },
      { en: 'According to', ja: '〜によると' },
      { en: 'This means that', ja: 'これは〜ということだ' },
      { en: 'In other words,', ja: '言い換えると' },
    ],
  },
  {
    role: 'conclusion',
    title: { ja: '結論で締める', en: 'Concluding' },
    phrases: [
      { en: 'In conclusion,', ja: '結論として' },
      { en: 'For these reasons,', ja: 'これらの理由から' },
      { en: 'To sum up,', ja: 'まとめると' },
      { en: 'That is why', ja: 'だから' },
      { en: 'In short,', ja: '要するに' },
      { en: 'To conclude,', ja: '結論として' },
      { en: 'In summary,', ja: 'まとめると' },
      { en: 'All in all,', ja: '全体として' },
      { en: 'For all these reasons,', ja: 'これらすべての理由から' },
      { en: 'This is why I believe that', ja: 'これが〜だと思う理由だ' },
    ],
  },
  {
    role: null,
    title: { ja: 'つなぎ（transition words）', en: 'Transition words' },
    phrases: [
      { en: 'However,', ja: 'しかし' },
      { en: 'In addition,', ja: 'さらに' },
      { en: 'Also,', ja: 'また' },
      { en: 'As a result,', ja: 'その結果' },
      { en: 'On the other hand,', ja: '一方で' },
      { en: 'Therefore,', ja: 'したがって' },
      { en: 'Moreover,', ja: 'そのうえ' },
      { en: 'Furthermore,', ja: 'さらに' },
      { en: 'Besides,', ja: 'それに' },
      { en: 'So,', ja: 'だから' },
      { en: 'Because of this,', ja: 'このため' },
      { en: 'In contrast,', ja: '対照的に' },
      { en: 'Instead,', ja: 'その代わりに' },
      { en: 'Similarly,', ja: '同じように' },
      { en: 'In this way,', ja: 'このようにして' },
      { en: 'As a result of', ja: '〜の結果として' },
    ],
  },
  {
    role: null,
    linking: true,
    title: { ja: 'パラグラフをつなぐ', en: 'Linking paragraphs' },
    phrases: [
      { en: 'On the one hand,', ja: '一方では（On the other hand, と組で使う）' },
      { en: 'Despite', ja: '〜にもかかわらず（後ろは名詞・-ing）' },
      { en: 'In spite of', ja: '〜にもかかわらず（後ろは名詞・-ing）' },
      { en: 'While', ja: '〜である一方で' },
      { en: 'Whereas', ja: '〜であるのに対して' },
      { en: 'In addition to', ja: '〜に加えて（後ろは名詞・-ing）' },
      { en: 'Apart from', ja: '〜のほかに（後ろは名詞・-ing）' },
      { en: 'At the same time,', ja: '同時に・その一方で' },
    ],
  },
  {
    role: null,
    title: { ja: '反対の意見にふれる', en: 'Mentioning the other side' },
    phrases: [
      { en: 'Some people say that', ja: '〜と言う人もいる' },
      { en: 'Some people may think that', ja: '〜と考える人もいるかもしれない' },
      { en: 'It is true that', ja: 'たしかに〜だ' },
      { en: 'Of course,', ja: 'もちろん' },
      { en: 'Although', ja: '〜だけれども' },
      { en: 'Even though', ja: '〜にもかかわらず' },
      { en: 'Still,', ja: 'それでも' },
      { en: 'Nevertheless,', ja: 'それにもかかわらず' },
    ],
  },
]
