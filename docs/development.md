# 開発ガイド

## 前提

- Node.js 18 以上（動作確認は v22）
- Cloudflare アカウント（デプロイ時）。ローカル開発だけならアカウント不要。

## セットアップ

```bash
npm install
```

## ローカル開発

```bash
npm run dev      # = wrangler dev
```

- 既定で `http://localhost:8787` で起動。
- `wrangler dev` は Durable Object と静的アセットをローカルでエミュレートする。

### 1対1 通話のローカル確認手順

1. `npm run dev` を実行。
2. ブラウザで `http://localhost:8787` を開く。
3. 同じ URL を **別タブ（または別ウィンドウ）** でもう一つ開く。
4. 両方で同じルームコードを入力して「参加する」。
5. 双方の映像が表示され、🎤 / 📷 / 退出 ボタンが動けば OK。

> **メモ**
> - カメラ/マイクは **HTTPS か localhost でのみ** 利用可能（ブラウザの仕様）。
>   `127.0.0.1` ではなく `localhost` を使うこと。
> - 同一 PC の2タブで同じカメラを共有してテストできる。
> - スマホ実機で試す場合はデプロイ後の HTTPS URL を使う（後述の `docs/deployment.md`）。

## 設定の検証（デプロイせずに確認）

```bash
npx wrangler deploy --dry-run
```

- `env.ROOMS (Room)` と `env.ASSETS` のバインディングが表示されればOK。

## ディレクトリ構成

```
.
├── src/index.js        # Worker + Room（Durable Object）
├── public/             # 静的アセット（assets バインディングで配信）
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── wrangler.jsonc      # Cloudflare Workers 設定
├── package.json
└── docs/               # ドキュメント
```

## よくある詰まりどころ

- **カメラが起動しない**: HTTPS か `localhost` で開いているか確認。ブラウザの権限も確認。
- **相手の映像が出ない**: STUN のみのため、環境によっては P2P が確立できないことがある
  （`docs/architecture.md` の TURN の項を参照）。
- **「ルームは満室です」**: 1ルームは2人まで。別のルームコードを使う。
