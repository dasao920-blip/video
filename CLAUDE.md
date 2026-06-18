# CLAUDE.md

このファイルは、このリポジトリで作業する AI エージェント（Claude など）と開発者向けの
要点まとめです。

## プロジェクト概要

**Crimson Talk** — Cloudflare Workers だけで動くシンプルな **1対1 ビデオチャット**。
映像/音声は WebRTC で P2P 直接通信し、Worker + Durable Object は
シグナリング（制御メッセージ）の中継のみを担う。

## やりとりの言語

- **日本語**を使う（会話・ドキュメント・コミットメッセージ・コード内コメント）。

## 主要コマンド

```bash
npm install                    # 依存インストール
npm run dev                    # ローカル起動（http://localhost:8787）
npx wrangler deploy --dry-run  # 設定検証（デプロイなし）
npm run deploy                 # 手動デプロイ（= wrangler deploy）
```

## ディレクトリ構成

```
src/index.js     # Worker エントリ + Room（Durable Object）
public/          # 静的アセット（assets バインディングで配信）
  index.html     #   ロビー + 通話画面
  styles.css     #   クリムゾンレッドのテーマ / 1画面完結
  app.js         #   WebRTC + シグナリングのクライアント処理
wrangler.jsonc   # Cloudflare Workers 設定
docs/            # 詳細ドキュメント
```

## アーキテクチャ要点

- `/api/room/:code/ws` の WebSocket → `env.ROOMS.idFromName(code)` で
  ルームコードごとの Durable Object `Room` に転送。それ以外は `ASSETS` で静的配信。
- `Room` は **WebSocket Hibernation API**（`acceptWebSocket`）で最大2接続を保持し、
  片方の `offer`/`answer`/`candidate` をもう片方へ中継。2人目が `initiator`。
- 詳細は [`docs/architecture.md`](docs/architecture.md)。

## 重要な制約（変更時の注意）

- **無料プランの Durable Objects は SQLite-backed 必須**。`wrangler.jsonc` の
  `migrations` を `new_sqlite_classes` から変更しないこと（`new_classes` にすると無料枠で動かない）。
- **Pages は使わない**。静的配信は Worker の `assets` バインディングで行う。
- 1ルーム = 2人まで。TURN は未使用（STUN のみ）。接続性を上げるなら
  `public/app.js` の `ICE_SERVERS` に TURN を追加。
- WebRTC は HTTPS / localhost でのみ動作（カメラ取得の制約）。

## デザイン方針

- テーマカラー: クリムゾンレッド（`#dc143c` 基調、変数は `public/styles.css` の `:root`）。
- **スクロールさせない**: `height: 100dvh; overflow: hidden;` を維持。
- PC / タブレット / スマホ対応（レスポンシブ）。`viewport-fit=cover` と
  `env(safe-area-inset-*)` でノッチ端末にも対応。

## デプロイ

- GitHub ↔ Cloudflare Workers Builds 連携済み。push で自動ビルド/デプロイ。
- 本番反映は通常「本番ブランチ（`main` 等）」への push。詳細は [`docs/deployment.md`](docs/deployment.md)。

## 開発の進め方（ルール）

- コミット前に、別セッションで必要なドキュメント（`docs/`・`README.md`・本ファイル）を
  最新化する。
- PR はユーザーから明示的に依頼されたときだけ作成する。
