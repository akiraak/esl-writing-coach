# TODO

## 設計

- [ ] 来学期の授業（ELL Lv6・Lv7）をサポートする機能を入れる（[plan](docs/plans/eap-level-6-7.md)）
  - [x] Phase 1: EAP Lv6・Lv7 の内容をネットで調べる（授業が始まったら、実物の課題・シラバスで確かめ直す）
  - [x] Phase 2: 入れる機能を決める → 住人の家をエッセイを書いて建てる「エッセイの街」（経緯の [モック](docs/plans/eap-level-6-7/index.html)）
  - [x] Phase 3: 「エッセイの街」を作る（[仕様](docs/plans/archive/essay-town.md)）
  - [ ] 授業が始まったら、「後で」のエッセイ対応（STEP 1〜3）を入れるかを実物の課題で決める
- [ ] URL でアクセスできるように外部公開する（[plan](docs/plans/publish-g3plus.md)。自分だけ・g3plus・AI は Claude Code のログイン・DB は新規）
  - [x] Step 1: アプリの公開モード（JWT の検証・待ち受け。契約は `docs/specs/deploy-g3plus.md`）
  - [x] Step 2: g3plus-ops の設定（`eslwriting/` の Dockerfile・compose、手順書。PC の Docker で 3 つのモードを確かめた）
  - [ ] Step 3: 公開（Access と Tunnel はユーザーの手作業）
    - [x] push して g3plus で起動（2026-12-29。まだ外からは開けない）
    - [x] Claude Code のトークン（ユーザー）・Access のアプリ・公開モード・Tunnel・DNS（2026-12-29。外からはログインへ移る）
    - [ ] ユーザー: ログインして開き、街で 1 文書いて返事が来るのを確かめる
  - [ ] Step 4: 後片付け（`AGENTS.md` の前提など）

## 実装（MVP）

（なし）

## 後で

- [ ] 序論・本論・結論のパラグラフを持つエッセイに対応する（thesis statement など。来学期の授業で出てきたら、実物の課題とアウトラインを見て決める。メモは [plan](docs/plans/archive/multi-paragraph-essay.md) の「後でやること」）
- [ ] AI の理由・例の候補をマップに直接足す（結論の前に入れる・空なら意見から・Ctrl+Z で戻せる。メモは [plan](docs/plans/archive/ideas-outline.md) の「後でやること」）
- [ ] AI の掘り下げの問い（選んでいる項目について考えを引き出す問い。作るか決める）
