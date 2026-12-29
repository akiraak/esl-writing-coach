# デプロイ契約（g3plus）

ESL Writing を自宅サーバ g3plus（Docker / Cloudflare Tunnel）に載せるための契約。**このファイルが正本**で、
g3plus-ops リポジトリの `eslwriting/`（`Dockerfile`・`docker-compose.yml`・`.env`）はここに従う。手順は g3plus-ops の `docs/workflows/eslwriting.md`。
決めた経緯は [プラン](../plans/archive/publish-g3plus.md)。

- 公開 URL: `https://eslwriting.chobi.me/`
- コンテナ名 / サービス名: `eslwriting`（Tunnel の宛先は `http://eslwriting:3021`）
- ポート: **3021**（ホストには開けない。届くのは同じ docker network の cloudflared だけ）
- **使うのは自分だけ**。AI が自分の Claude Code のログインで動くため、ほかの人には開けない（開けるなら `ESL_AI=api` に変え、人ごとにデータを分ける）

## ランタイム

| 項目 | 値 |
|---|---|
| Node | 22 以上（`node:sqlite` を使う。`--disable-warning=ExperimentalWarning` を付ける） |
| ビルド | `npm ci` → `npm run build`。入力は `package*.json`・`tsconfig.json`・`src/`。ネイティブビルドは無い |
| 本番依存 | 1 個（`@anthropic-ai/sdk`）。`npm ci --omit=dev` の `node_modules` が要る |
| 起動 | `node --disable-warning=ExperimentalWarning dist/main.js` |
| 同梱するもの | `dist/`・`web/`・`node_modules/`・`package.json` |
| Claude Code | `claude` を PATH に置く。`CLAUDE_CODE_OAUTH_TOKEN` でログインする。HOME に書けること |
| TZ | `America/Los_Angeles`（パラグラフの id の日付・バックアップの日付に効く） |

## 永続化

`ESL_DB_PATH` の SQLite（WAL モード）だけ。**ファイルではなくフォルダごと** volume に付ける（`-wal`・`-shm` も隣に書くため）。
ホストの `/home/ubuntu/esl-writing-data/` → コンテナの `/data`、`ESL_DB_PATH=/data/esl-writing.db`。
DB はサーバで新しく作り、PC の DB は移さない（2026-12-29 ユーザーの決定）。

バックアップは起動時と 1 時間ごとに Dropbox の `<DROPBOX_ROOT>/backups/` へ。**PC の分と名前が同じになるので `DROPBOX_ROOT` を必ず分ける**（`/akira/Documents/esl-writing-g3plus`）。

## 環境変数

| 変数 | 必須 | 内容 |
|---|---|---|
| `PORT` | ✅ | `3021` |
| `ESL_DB_PATH` | ✅ | `/data/esl-writing.db` |
| `PUBLIC_HOST` | 公開で ✅ | `eslwriting.chobi.me` |
| `CF_ACCESS_TEAM` | 公開で ✅ | Zero Trust のチーム名 |
| `CF_ACCESS_AUD` | 公開で ✅ | Access Application の AUD タグ（作らないと得られない） |
| `CF_ACCESS_EMAIL` | 公開で ✅ | 許可するメールアドレス（値はこのリポジトリに書かない） |
| `CLAUDE_CODE_OAUTH_TOKEN` | AI に ✅ | 端末の `claude setup-token` で作る長期のトークン。無いと AI の機能だけが失敗する |
| `DROPBOX_APP_KEY`・`DROPBOX_APP_SECRET`・`DROPBOX_REFRESH_TOKEN` | バックアップに ✅ | daily-note と共用 |
| `DROPBOX_ROOT` | ✅ | `/akira/Documents/esl-writing-g3plus` |

`ANTHROPIC_API_KEY` は入れない。このリポジトリは公開なので、値はどれも g3plus-ops の `.env`（git 管理外）にだけ置く。

### 起動モード

判定は `src/config.ts` の `loadPublicConfig`。

| 公開の 4 変数 | 挙動 |
|---|---|
| 全部そろう | 公開モード。`0.0.0.0` で待ち受け、公開の名前に来たものは `Cf-Access-Jwt-Assertion` の検証が必須 |
| 全部空 | この PC（コンテナ）の中だけ。`127.0.0.1` で待ち受ける |
| 一部だけ | 起動しない（認証の抜けたまま公開しない） |

- **無認証の口は無い**。JWT を免除するのは、接続元がループバックで Host もローカルの名前のときだけ
- healthcheck は**コンテナの中から** `http://127.0.0.1:3021/` を叩く（どちらのモードでも 200）
- 順番は必ず **Access → `.env` → Tunnel の名前**
- Tunnel で Host を書き換えない（`httpHostHeader`。アプリが名前で JWT の要否を決めるため）
- 待ち時間: AI の返事に 5〜60 秒かかる。Cloudflare は 100 秒で切るが、書いた文は先に保存しているので消えない

## 外向き通信

`api.anthropic.com` など Claude Code の通信（AI のボタンを押したときと、お題の補充）・Dropbox（バックアップ）・`<team>.cloudflareaccess.com`（JWT の鍵）。

## コードの転送

リポジトリは公開なので、サーバの `/home/ubuntu/esl-writing-coach` に鍵なしで clone し、`git pull` で更新する。載るのは push したコミットだけ。
