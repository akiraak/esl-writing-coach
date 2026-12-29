# 外部公開（g3plus + Cloudflare Access）

2026-12-29 作成。

## 目的・背景

- どこからでも URL で開けるようにする（ユーザーの依頼）。「エッセイの街」（[essay-town.md](archive/essay-town.md)）と合わせて進める
- 決めたこと（2026-12-29 ユーザー）: **使うのは自分だけ** / 置き場所は自宅サーバ **g3plus** / AI は **Claude Code のログイン**（サブスクリプションの利用枠） / **DB は新規に作る**
- これまでの決定「ローカルで動かす・認証は付けない・公開サーバには置かない」（2026-11-08）を変える

## 対応方針

daily-note と同じ形（Docker + Cloudflare Tunnel + Cloudflare Access）にそろえる。

- URL は `https://eslwriting.chobi.me/`（案）、コンテナ名 `eslwriting`、ポート 3021（ホストには開けない）
- **認証は二重**: Cloudflare Access（自分の Google アカウントだけ）と、アプリの中での JWT の検証（`src/server/access-jwt.ts`。daily-note から移す）
- **起動モードは環境変数 4 つで決まる**（`PUBLIC_HOST`・`CF_ACCESS_TEAM`・`CF_ACCESS_AUD`・`CF_ACCESS_EMAIL`）
  - 全部ある → 公開モード（`0.0.0.0` で待ち受け、公開の名前で来たものは JWT が必須）
  - 全部無い → 今までどおりローカルだけ（`127.0.0.1`）
  - 一部だけ → 起動しない（認証の抜けたまま公開しない）
- JWT を免除するのは、**接続元がループバックで、Host もローカルの名前のとき**だけ。無認証の口は作らない
- 書き込みの守り（Origin・`X-ESL-Request`・JSON・CSP）は公開モードでも同じ
- **AI**: イメージに Claude Code を入れ、`CLAUDE_CODE_OAUTH_TOKEN`（端末の `claude setup-token` で作る。`.env` だけに置く）で動かす。使うのは自分だけなので、この形でよい。ほかの人にも開けるときは API に変える
- **DB**: サーバに新しい空の DB を作る（ホストの `/home/ubuntu/esl-writing-data/` をコンテナに付ける）。この PC の今の DB（11 月の 3 つ）は消さずに残し、移さない
- **バックアップ**: 今と同じく Dropbox へ毎時。今までのバックアップと混ざらないよう、置き場所を `/akira/Documents/esl-writing-g3plus` に分ける
- TZ は `America/Los_Angeles`（id の日付・「今日」のため）

## Step

- **Step 1: アプリの公開モード** — 設定・JWT の検証・待ち受け・テスト。`docs/specs/deploy-g3plus.md` にデプロイの契約を書く
- **Step 2: g3plus-ops の設定** — `eslwriting/` に Dockerfile・compose・`.env.example`、手順書、ポートの表
- **Step 3: 公開** — push → サーバで clone・build・起動（まずローカルだけのモード）→ Access（ユーザーの手作業）→ AUD を入れて公開モード → Tunnel の名前（ユーザーの手作業）→ 外から確かめる
- **Step 4: 後片付け** — `AGENTS.md` の前提・データ保存・技術スタックを直す

順番は必ず「Access → `.env` → Tunnel」。逆にすると、認証の無いまま公開される時間ができる。

## 影響範囲

`src/config.ts`・`src/main.ts`・`src/server/guard.ts`・`src/server/server.ts`・新しい `src/server/access-jwt.ts`、`~/g3plus-ops`（別のリポジトリ）。

## テスト方針

- 設定の 3 つの分かれ方、JWT（正しい・期限切れ・別の宛先・別の人・署名違い・alg 違い・無い）、Host の詐称、公開の名前での Origin
- 公開の後: ログインしていないブラウザで開けないこと、サーバに直接 JWT 無しで送って 403 になること
