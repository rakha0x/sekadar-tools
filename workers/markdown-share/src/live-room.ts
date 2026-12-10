import { DurableObject } from "cloudflare:workers";

export interface Env {
  SHARE_KV: KVNamespace;
  LIVE_ROOMS: DurableObjectNamespace;
  ALLOWED_ORIGINS: string;
}

type LiveRole = "host" | "edit" | "view";

interface RoomAuth {
  hostCap: string;
  editCap: string;
  viewCap: string;
  createdAt: number;
}

const AUTH_KEY = "live-room-auth-v1";
const REJECTED_TAG = "__rejected__";
const MAX_PARTICIPANTS = 64;
const HOST_GRACE_MS = 10_000;
const MAX_FRAME_BYTES = 8 * 1024 * 1024;

const CHANNEL_DOC = 0;
const CHANNEL_REVIEW = 1;
const CHANNEL_AWARENESS = 2;
const CHANNEL_CONTROL = 3;
const KIND_REQUEST = 0;
const KIND_UPDATE = 1;

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Live Share relay. Stores only the room capabilities; document, review and
 * awareness frames are relayed verbatim and never persisted.
 */
export class LiveRoom extends DurableObject<Env> {
  async fetch(request: Request): Promise<Response> {
    const upgrade = request.headers.get("Upgrade");
    if (upgrade === null || upgrade.toLowerCase() !== "websocket") {
      return new Response("Expected Upgrade: websocket", { status: 426 });
    }

    const params = new URL(request.url).searchParams;
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    let auth = await this.ctx.storage.get<RoomAuth>(AUTH_KEY);
    const cap = params.get("cap");
    let role: LiveRole;

    if (auth === undefined) {
      if (params.get("create") !== "1") return this.reject(server, client, 4401, "room not found");
      const hostCap = params.get("hostCap");
      const editCap = params.get("editCap");
      const viewCap = params.get("viewCap");
      if (hostCap === null || editCap === null || viewCap === null) {
        return this.reject(server, client, 4401, "invalid credentials");
      }
      auth = { hostCap, editCap, viewCap, createdAt: Date.now() };
      await this.ctx.storage.put(AUTH_KEY, auth);
      role = "host";
    } else if (cap !== null && constantTimeEqual(cap, auth.hostCap)) {
      role = "host";
    } else if (cap !== null && constantTimeEqual(cap, auth.editCap)) {
      role = "edit";
    } else if (cap !== null && constantTimeEqual(cap, auth.viewCap)) {
      role = "view";
    } else {
      return this.reject(server, client, 4401, "unauthorized");
    }

    if (role !== "host" && this.ctx.getWebSockets("host").length === 0) {
      return this.reject(server, client, 4404, "room unavailable");
    }
    if (this.ctx.getWebSockets().length >= MAX_PARTICIPANTS) {
      return this.reject(server, client, 4429, "room full");
    }

    this.ctx.acceptWebSocket(server, [role]);
    if (role === "host") await this.ctx.storage.deleteAlarm();
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message === "string") return;
    if (message.byteLength < 2) return;
    if (message.byteLength > MAX_FRAME_BYTES) {
      ws.close(1009, "message too large");
      return;
    }

    const bytes = new Uint8Array(message);
    const channel = bytes[0];
    const kind = bytes[1];
    const role = this.roleOf(ws);

    if (channel === CHANNEL_CONTROL) {
      if (kind === KIND_UPDATE && role === "host") await this.endSession(ws, message);
      return;
    }

    if (!this.accepts(channel, kind, role)) return;
    this.relay(ws, message);
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    if (this.roleOf(ws) === "host") {
      await this.ctx.storage.setAlarm(Date.now() + HOST_GRACE_MS);
    }
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    if (this.roleOf(ws) === "host") {
      await this.ctx.storage.setAlarm(Date.now() + HOST_GRACE_MS);
    }
  }

  async alarm(): Promise<void> {
    if (this.ctx.getWebSockets("host").length > 0) return;
    const frame = new Uint8Array([CHANNEL_CONTROL, KIND_UPDATE]);
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(frame);
      } catch {
        /* socket already gone */
      }
      try {
        socket.close(4410, "host disconnected");
      } catch {
        /* socket already gone */
      }
    }
    await this.ctx.storage.deleteAll();
  }

  private roleOf(ws: WebSocket): string {
    const tags = this.ctx.getTags(ws);
    return tags.length > 0 ? tags[0] : REJECTED_TAG;
  }

  private accepts(channel: number, kind: number, role: string): boolean {
    if (channel === CHANNEL_AWARENESS) return true;
    if (channel === CHANNEL_DOC) {
      if (kind === KIND_REQUEST) return true;
      return kind === KIND_UPDATE && (role === "host" || role === "edit");
    }
    if (channel === CHANNEL_REVIEW) {
      return kind === KIND_REQUEST || kind === KIND_UPDATE;
    }
    return false;
  }

  private relay(sender: WebSocket, frame: ArrayBuffer): void {
    for (const socket of this.ctx.getWebSockets()) {
      if (socket === sender) continue;
      try {
        socket.send(frame);
      } catch {
        /* socket already gone */
      }
    }
  }

  private async endSession(sender: WebSocket, frame: ArrayBuffer): Promise<void> {
    for (const socket of this.ctx.getWebSockets()) {
      if (socket === sender) continue;
      try {
        socket.send(frame);
      } catch {
        /* socket already gone */
      }
    }
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.close(1000, "host ended session");
      } catch {
        /* socket already gone */
      }
    }
    await this.ctx.storage.deleteAll();
    await this.ctx.storage.deleteAlarm();
  }

  private reject(server: WebSocket, client: WebSocket, code: number, reason: string): Response {
    try {
      this.ctx.acceptWebSocket(server, [REJECTED_TAG]);
      server.close(code, reason);
    } catch {
      /* socket already unusable */
    }
    return new Response(null, { status: 101, webSocket: client });
  }
}
