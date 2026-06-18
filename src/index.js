// Cloudflare Worker エントリポイント
//
// 役割:
//   - /api/room/:code/ws への WebSocket 接続を、ルームコードごとの
//     Durable Object "Room" に転送する（シグナリングの中継）。
//   - それ以外のリクエストは静的アセット（public/）を配信する。
//
// 映像/音声そのものはブラウザ間の WebRTC P2P で直接流れるため、
// Worker / Durable Object は接続確立のための小さなメッセージ
// （SDP offer/answer・ICE candidate）を中継するだけ。

export default {
  /**
   * @param {Request} request
   * @param {{ ROOMS: DurableObjectNamespace, ASSETS: Fetcher }} env
   */
  async fetch(request, env) {
    const url = new URL(request.url);

    // 例: /api/room/abc123/ws
    const match = url.pathname.match(/^\/api\/room\/([^/]+)\/ws$/);
    if (match) {
      const code = decodeURIComponent(match[1]).toLowerCase();

      // 同じルームコードからは必ず同じ Durable Object インスタンスに到達する
      const id = env.ROOMS.idFromName(code);
      const stub = env.ROOMS.get(id);
      return stub.fetch(request);
    }

    // 静的アセット（index.html / styles.css / app.js など）
    return env.ASSETS.fetch(request);
  },
};

/**
 * ルーム1つを表す Durable Object。
 * 最大2接続を保持し、片方から届いたシグナリングメッセージを
 * もう片方へそのまま中継する。WebSocket Hibernation API を使用。
 */
export class Room {
  /**
   * @param {DurableObjectState} state
   */
  constructor(state) {
    this.state = state;
  }

  async fetch(request) {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("WebSocket が必要です", { status: 426 });
    }

    // すでに2接続いる場合は満室
    const existing = this.state.getWebSockets();
    if (existing.length >= 2) {
      return new Response("ルームは満室です（最大2人）", { status: 409 });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    // Hibernation API で接続を受け入れる（アイドル中の課金を避ける）
    this.state.acceptWebSocket(server);

    // この接続を入れた後の人数。2人目が WebRTC の offer を作る役割。
    const count = this.state.getWebSockets().length;
    server.send(
      JSON.stringify({
        type: "welcome",
        // 1人目は相手を待つ側(false)、2人目は発信側(true)
        initiator: count === 2,
        peers: count,
      }),
    );

    // すでに相手がいれば、相手にも「参加者が来た」と通知
    if (count === 2) {
      for (const ws of this.state.getWebSockets()) {
        if (ws !== server) {
          this.safeSend(ws, { type: "peer-joined" });
        }
      }
    }

    return new Response(null, { status: 101, webSocket: client });
  }

  /**
   * クライアントからのメッセージを相手の接続へ中継する。
   */
  async webSocketMessage(ws, message) {
    for (const other of this.state.getWebSockets()) {
      if (other !== ws && other.readyState === WebSocket.OPEN) {
        try {
          other.send(message);
        } catch {
          // 送信失敗は無視（相手が切断直後など）
        }
      }
    }
  }

  async webSocketClose(ws) {
    this.notifyPeerLeft(ws);
  }

  async webSocketError(ws) {
    this.notifyPeerLeft(ws);
  }

  notifyPeerLeft(closing) {
    for (const other of this.state.getWebSockets()) {
      if (other !== closing) {
        this.safeSend(other, { type: "peer-left" });
      }
    }
  }

  safeSend(ws, obj) {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(obj));
      } catch {
        // 無視
      }
    }
  }
}
