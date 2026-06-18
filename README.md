# Crimson Talk 🎥

Cloudflare Workers だけで動く、シンプルな **1対1 ビデオチャット** アプリ。

- 🆓 **無料の Cloudflare Workers** で完結（Pages は不使用）
- 📱 PC / タブレット / スマホ対応（レスポンシブ）
- 🎨 クリムゾンレッドのかっこいい UI、**1画面完結（スクロールなし）**
- 🔗 ルームコード or 招待リンクで参加
- 🔒 映像/音声は WebRTC で **P2P 直接通信**（サーバーは中継しない）

## 仕組み

ブラウザ間は WebRTC で直接つながり、Cloudflare の Worker + Durable Object は
接続確立のための **シグナリング（制御メッセージ）の中継**だけを担当します。
詳細は [`docs/architecture.md`](docs/architecture.md) を参照。

## 使い方

1. デプロイ後の URL を開く。
2. ルームコードを入力（または「ランダムなルームを作成」）して「参加する」。
3. 相手に同じルームコード、または「招待リンクをコピー」で URL を共有。
4. 二人が同じルームに入ると通話が始まります。

## 開発

```bash
npm install
npm run dev      # http://localhost:8787
```

- ローカル確認手順: [`docs/development.md`](docs/development.md)
- デプロイ: [`docs/deployment.md`](docs/deployment.md)

## 技術スタック

- Cloudflare Workers（静的アセット配信 + ルーティング）
- Durable Objects（SQLite-backed、WebSocket Hibernation でシグナリング中継）
- WebRTC（ブラウザ標準。映像/音声の P2P 通信）
- 依存ライブラリ・ビルドツールなしの素の HTML / CSS / JS

## ドキュメント

| ドキュメント | 内容 |
| --- | --- |
| [`docs/architecture.md`](docs/architecture.md) | 構成・シグナリングフロー・設計上の制約 |
| [`docs/development.md`](docs/development.md) | ローカル開発・動作確認手順 |
| [`docs/deployment.md`](docs/deployment.md) | デプロイ（GitHub 連携・無料プラン） |
| [`CLAUDE.md`](CLAUDE.md) | AI エージェント / 開発者向けの要点まとめ |
