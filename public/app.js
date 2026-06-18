// Crimson Talk — フロントエンドのビデオチャットロジック
//
// 流れ:
//   1. ローカルのカメラ/マイクを取得（getUserMedia）
//   2. ルームの WebSocket に接続（Worker → Durable Object）
//   3. シグナリング（SDP offer/answer・ICE）を相手と交換
//   4. WebRTC P2P で映像/音声を直接やり取り

// --- STUN サーバー（無料・公開）。TURN は使わないシンプル構成 ---
const ICE_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

// --- DOM 参照 ---
const $ = (id) => document.getElementById(id);
const lobby = $("lobby");
const callScreen = $("call");
const roomInput = $("room-input");
const lobbyError = $("lobby-error");
const localVideo = $("local-video");
const remoteVideo = $("remote-video");
const remotePlaceholder = $("remote-placeholder");
const statusEl = $("status");

// --- 状態 ---
let pc = null; // RTCPeerConnection
let ws = null; // シグナリング用 WebSocket
let localStream = null;
let roomCode = "";

// =========================================================
// ロビー
// =========================================================
function randomCode() {
  return Math.random().toString(36).slice(2, 8);
}

function normalizeCode(raw) {
  return (raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

$("join-btn").addEventListener("click", () => {
  const code = normalizeCode(roomInput.value);
  if (!code) {
    showLobbyError("ルームコードを入力してください");
    return;
  }
  start(code);
});

$("random-btn").addEventListener("click", () => {
  start(randomCode());
});

roomInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") $("join-btn").click();
});

function showLobbyError(msg) {
  lobbyError.textContent = msg;
  lobbyError.hidden = false;
}

// URL の ?room=xxx があれば自動入力（招待リンク対応）
const params = new URLSearchParams(location.search);
const presetRoom = normalizeCode(params.get("room"));
if (presetRoom) {
  roomInput.value = presetRoom;
}

// =========================================================
// 映像の割り当て + 再生
// =========================================================
// スマホ（特に iOS Safari）では autoplay 属性だけでは再生が始まらない
// ことがあるため、srcObject 設定後に明示的に play() を呼ぶ。
function attachStream(videoEl, stream) {
  videoEl.srcObject = stream;
  const p = videoEl.play();
  if (p && typeof p.catch === "function") {
    p.catch((err) => console.warn("video.play() に失敗", err));
  }
}

// =========================================================
// 通話開始
// =========================================================
async function start(code) {
  roomCode = code;

  // 1. カメラ/マイク取得
  try {
    localStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user" },
      audio: true,
    });
  } catch (err) {
    showLobbyError(
      "カメラ/マイクを使用できません。ブラウザの許可設定を確認してください。",
    );
    console.error(err);
    return;
  }

  // 画面切り替え（先に表示してから映像を割り当てる）
  // iOS Safari は display:none の <video> に srcObject を設定すると
  // 自動再生されないため、表示後に割り当てて明示的に play() する。
  lobby.hidden = true;
  callScreen.hidden = false;
  setStatus("接続中…");

  attachStream(localVideo, localStream);

  // 共有しやすいよう URL を更新
  history.replaceState(null, "", `?room=${encodeURIComponent(code)}`);

  connectSignaling(code);
}

// =========================================================
// シグナリング（WebSocket）
// =========================================================
function connectSignaling(code) {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  ws = new WebSocket(
    `${proto}://${location.host}/api/room/${encodeURIComponent(code)}/ws`,
  );

  ws.addEventListener("message", async (event) => {
    const msg = JSON.parse(event.data);

    switch (msg.type) {
      case "welcome":
        // 2人目（initiator）が offer を作成する役割
        createPeerConnection();
        if (msg.initiator) {
          await makeOffer();
        } else {
          setStatus("相手の参加を待っています…");
        }
        break;

      case "peer-joined":
        setStatus("相手が参加しました");
        break;

      case "peer-left":
        setStatus("相手が退出しました");
        remoteVideo.srcObject = null;
        remotePlaceholder.hidden = false;
        break;

      case "offer":
        await pc.setRemoteDescription(msg.sdp);
        await addLocalTracksIfNeeded();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        signal({ type: "answer", sdp: pc.localDescription });
        break;

      case "answer":
        await pc.setRemoteDescription(msg.sdp);
        break;

      case "candidate":
        try {
          await pc.addIceCandidate(msg.candidate);
        } catch (err) {
          console.warn("ICE candidate 追加に失敗", err);
        }
        break;
    }
  });

  ws.addEventListener("close", () => {
    if (callScreen.hidden) return;
    setStatus("接続が切れました");
  });

  ws.addEventListener("error", () => setStatus("接続エラー"));
}

function signal(obj) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(obj));
  }
}

// =========================================================
// WebRTC
// =========================================================
function createPeerConnection() {
  pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

  // ICE candidate を相手へ送る
  pc.addEventListener("icecandidate", (e) => {
    if (e.candidate) {
      signal({ type: "candidate", candidate: e.candidate });
    }
  });

  // 相手の映像/音声を受信
  pc.addEventListener("track", (e) => {
    attachStream(remoteVideo, e.streams[0]);
    remotePlaceholder.hidden = true;
    setStatus("通話中");
  });

  pc.addEventListener("connectionstatechange", () => {
    if (pc.connectionState === "connected") setStatus("通話中");
    if (pc.connectionState === "failed") setStatus("接続に失敗しました");
  });
}

let tracksAdded = false;
async function addLocalTracksIfNeeded() {
  if (tracksAdded || !localStream) return;
  for (const track of localStream.getTracks()) {
    pc.addTrack(track, localStream);
  }
  tracksAdded = true;
}

async function makeOffer() {
  await addLocalTracksIfNeeded();
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  signal({ type: "offer", sdp: pc.localDescription });
}

function setStatus(text) {
  statusEl.textContent = text;
}

// =========================================================
// 操作ボタン
// =========================================================
$("mic-btn").addEventListener("click", () => {
  const track = localStream?.getAudioTracks()[0];
  if (!track) return;
  track.enabled = !track.enabled;
  $("mic-btn").classList.toggle("off", !track.enabled);
});

$("cam-btn").addEventListener("click", () => {
  const track = localStream?.getVideoTracks()[0];
  if (!track) return;
  track.enabled = !track.enabled;
  $("cam-btn").classList.toggle("off", !track.enabled);
});

$("hangup-btn").addEventListener("click", () => {
  hangup();
});

$("share-btn").addEventListener("click", async () => {
  const url = `${location.origin}/?room=${encodeURIComponent(roomCode)}`;
  try {
    if (navigator.share) {
      await navigator.share({ title: "Crimson Talk", url });
    } else {
      await navigator.clipboard.writeText(url);
      const btn = $("share-btn");
      const original = btn.textContent;
      btn.textContent = "コピーしました！";
      setTimeout(() => (btn.textContent = original), 1500);
    }
  } catch {
    // ユーザーがキャンセルした場合など
  }
});

function hangup() {
  if (pc) {
    pc.close();
    pc = null;
  }
  if (ws) {
    ws.close();
    ws = null;
  }
  if (localStream) {
    localStream.getTracks().forEach((t) => t.stop());
    localStream = null;
  }
  tracksAdded = false;
  // ロビーへ戻る
  callScreen.hidden = true;
  lobby.hidden = false;
  history.replaceState(null, "", location.pathname);
}

// タブを閉じる前に後片付け
window.addEventListener("beforeunload", () => {
  if (ws) ws.close();
});
