# アーキテクチャ

Crimson Talk は **Cloudflare Workers のみ**（Pages 不使用）で動くシンプルな
1対1 ビデオチャットです。映像/音声は WebRTC で**ブラウザ間を直接 P2P**で流れ、
Cloudflare 側は接続確立のためのシグナリング（小さな制御メッセージ）の中継だけを担います。

## 全体像

```
ブラウザA ─┐                              ┌─ ブラウザB
           │   WebSocket（シグナリング）   │
           └──►  Cloudflare Worker  ◄──────┘
                       │ idFromName(ルームコード)
                       ▼
              Durable Object "Room"
              （ルームごと・最大2接続を中継）

ブラウザA ◄════ WebRTC P2P 映像/音声（直接）════► ブラウザB
```

- 映像トラフィックは Cloudflare を経由しないため、無料プランでも帯域コストはほぼかからない。

## コンポーネント

| ファイル | 役割 |
| --- | --- |
| `src/index.js` | Worker エントリ。`/api/room/:code/ws` を Durable Object へルーティング。それ以外は `ASSETS` で静的配信。`Room` クラスを export。 |
| `Room`（`src/index.js` 内） | Durable Object。WebSocket Hibernation API で最大2接続を保持し、片方のメッセージをもう片方へ中継。 |
| `public/index.html` | ロビー＋通話画面（シングルページ）。 |
| `public/styles.css` | クリムゾンレッドのテーマ、1画面完結（スクロールなし）、レスポンシブ。 |
| `public/app.js` | WebRTC（getUserMedia / RTCPeerConnection）とシグナリングのクライアント処理。 |

## シグナリングのフロー

1. クライアントが `wss://<host>/api/room/<code>/ws` へ接続。
2. Worker が `env.ROOMS.idFromName(code)` で同じルームコード = 同じ Durable Object に転送。
3. `Room` は接続を `acceptWebSocket`（Hibernation）し、`welcome` を返す。
   - 入室後の人数が **2人なら `initiator: true`**（= その2人目が WebRTC offer を作成する役割）。
   - 1人目は `initiator: false` で相手を待つ。
4. 以降、`offer` / `answer` / `candidate`（ICE）メッセージを `Room` が相手へそのまま中継。
5. P2P が確立すると、映像/音声はブラウザ間で直接流れる。
6. 切断時は `Room` が相手へ `peer-left` を通知。

### メッセージ種別（JSON）

| type | 方向 | 内容 |
| --- | --- | --- |
| `welcome` | DO→client | `initiator`(bool), `peers`(数) |
| `peer-joined` / `peer-left` | DO→client | 相手の入退室通知 |
| `offer` / `answer` | client↔client（DO中継） | `sdp` |
| `candidate` | client↔client（DO中継） | `candidate`（ICE） |

## 設計上の制約・前提

- **無料プランの Durable Objects は SQLite-backed のみ**。`wrangler.jsonc` の
  `migrations` で `new_sqlite_classes: ["Room"]` として登録している（必須）。
- **1ルーム最大2接続**。3人目は HTTP 409 で拒否。
- **TURN は未使用**（Google 公開 STUN のみ）。多くの環境で繋がるが、対称 NAT や
  一部の企業ネットワークでは稀に接続できない。将来必要なら `public/app.js` の
  `ICE_SERVERS` に TURN（例: Cloudflare Realtime TURN）を追加すれば対応可能。
- WebRTC の `getUserMedia` は**セキュアコンテキスト必須**（HTTPS もしくは localhost）。
