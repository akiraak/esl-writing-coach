# AI の呼び出しを Claude Code に切り替える

2026-12-06 作成。同日、ユーザーが「全部 Claude Code に切り替える」と決めた。

## 目的・背景

AI の機能は Anthropic API（`ANTHROPIC_API_KEY`）で呼んでいたが、クレジット残高が無くなり使えなくなった。
このアプリは自分の PC で自分だけが使うので、ログイン済みの Claude Code（`claude -p`）をサーバから呼び、サブスクリプションの利用枠で動かす。

- 公式ページ（code.claude.com/docs/en/legal-and-compliance）が禁じているのは、他の人に自分のログインを使わせる・ログイン情報をアプリが集めて扱うこと。
  自分だけの使い方は当たらないが、「よい」と明記されてもいない。**このアプリを公開・配布するときは API に戻す**
- 利用枠は普段の Claude Code と共通

## 対応方針

- 変えるのは呼び出しの 1 か所（`callJson`）だけ。プロンプト・スキーマ・検証・API・DB は変えない。モデル（`claude-opus-5-5`）と effort も同じ
- **`.env` の `ESL_AI`**: `claude`（既定）か `api`（今までの Anthropic API。`ANTHROPIC_API_KEY` が要る）。`claude` の場所は `ESL_CLAUDE_PATH`（既定は PATH の `claude`）
- `claude -p` の呼び方（`src/ai/claude-code.ts`）:
  - システムプロンプトは `--system-prompt`、出力は `--json-schema`（結果の `structured_output`）。下書きなどの本文は**標準入力**で渡す（引数にするとほかのプロセスから見える）
  - 道具・MCP・スキル・設定・CLAUDE.md は読ませない（`--tools ""`・`--strict-mcp-config`・`--safe-mode` など）。作業フォルダは一時フォルダ。セッションは残さない
  - **環境変数の `ANTHROPIC_*` は渡さない**（あると API キーの方が使われる）。`CLAUDE*` もログインに要るもの以外は渡さない（effort などが上書きされるため）。`DROPBOX_*` も渡さない
  - ログイン情報のファイルにはアプリから触らない
  - 5 分で打ち切る。失敗は今と同じ `AiApiError`（502）・`AiRefusedError`（422）
- 起動時に `claude --version` を確かめ、動かなければ AI なしで起動する（今のキーが無いときと同じ）
- **「AI に質問」の会話**: `claude -p` には会話を 1 回で渡す形が無いので、`<user>`・`<assistant>` で順に並べた 1 つのメッセージにする。
  前に「その英文」を下書きのことと読み違えた（`draft-chat-history.md`）ので、同じ質問で確かめる
- 画面の「ANTHROPIC_API_KEY が…」の文を、どちらの呼び方でも合う文にする

## 影響範囲

- 足す: `src/ai/claude-code.ts`・`src/ai/anthropic-api.ts`（今の SDK の呼び出しを移す）
- 変える: `src/ai/client.ts`・`src/config.ts`・`src/main.ts`・`src/server/api.ts`（文）・`src/shared/i18n/`・`.env.example`・テスト・`CLAUDE.md`

## Step

1. 呼び出しを分け、Claude Code の呼び出しと設定を足す
2. 本物で全部の機能を 1 回ずつ確かめる
3. `CLAUDE.md`・後片付け

## テスト方針

- 設定: 既定は `claude`、`api` でキーが無ければ null、知らない値は `ConfigError`
- 渡す環境変数・引数、会話の並べ方、結果の読み方（成功・エラー・拒否・形が違う）
- 偽の `claude`（小さなスクリプト）で、標準入力が届くこと・無いコマンド・打ち切り
- 本物: 採点・テーマ・理由と例・アウトラインの指摘・AI案への質問・AI に質問（続きの会話）・日本語訳・練習
