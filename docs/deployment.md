# デプロイガイド

このプロジェクトは **GitHub と Cloudflare Workers が連携済み** の前提です
（Cloudflare の "Workers Builds" / GitHub 連携）。

## 連携済み環境での自動デプロイ

1. 変更をコミットして GitHub に push する。
2. Cloudflare Workers Builds が push を検知し、自動でビルド＆デプロイする。
   - 既定のデプロイコマンドは `npx wrangler deploy`。
   - **本番デプロイは通常「本番ブランチ（多くは `main`）」への push** で行われる。
     それ以外のブランチ（例: `claude/...`）は設定により**プレビューデプロイ**になるか、
     デプロイされない場合がある。本番反映したい場合は本番ブランチへマージする。
3. デプロイ後、`https://video-chat.<アカウント>.workers.dev`（またはカスタムドメイン）で公開される。

> Cloudflare ダッシュボード → Workers & Pages → 対象 Worker → Settings → Builds で
> ビルドコマンド・デプロイ対象ブランチを確認・変更できる。

## 手動デプロイ（任意）

ローカルから直接デプロイする場合:

```bash
npx wrangler login     # 初回のみ
npm run deploy         # = wrangler deploy
```

## 無料プランについて

- **Durable Objects** は 2025年4月以降、無料プランでも利用可能（**SQLite-backed クラスのみ**）。
  本プロジェクトは `wrangler.jsonc` の `migrations` で
  `new_sqlite_classes: ["Room"]` として登録済み。
- **静的アセット配信** と **静的アセットへのリクエスト** は無料。
- Worker のリクエスト数・Durable Objects のリクエスト/ストレージには無料枠の上限がある
  （個人利用の 1対1 ビデオチャットなら通常は無料枠で十分）。

## デプロイ前チェック

```bash
npx wrangler deploy --dry-run
```

設定エラーがないこと、`Room`（Durable Object）と `ASSETS` のバインディングが
認識されていることを確認する。
