import * as Y from "yjs";
import {
  Awareness,
  applyAwarenessUpdate,
  encodeAwarenessUpdate,
  removeAwarenessStates,
} from "y-protocols/awareness";
import { LIMITS } from "../constants";

export const CHANNEL_DOC = 0;
export const CHANNEL_REVIEW = 1;
export const CHANNEL_AWARENESS = 2;
export const CHANNEL_CONTROL = 3;

export const KIND_REQUEST = 0;
export const KIND_UPDATE = 1;

/** End-session signal on the control channel. */
export const CONTROL_END = 1;

export type LiveStatus = "connecting" | "live" | "expired" | "ended";

export function encodeFrame(
  channel: number,
  kind: number,
  payload: Uint8Array
): ArrayBuffer {
  const out = new Uint8Array(2 + payload.length);
  out[0] = channel;
  out[1] = kind;
  out.set(payload, 2);
  return out.buffer as ArrayBuffer;
}

export function decodeFrame(buffer: ArrayBuffer): {
  channel: number;
  kind: number;
  payload: Uint8Array;
} {
  const bytes = new Uint8Array(buffer);
  return {
    channel: bytes[0],
    kind: bytes[1],
    payload: bytes.slice(2),
  };
}

export function wsBase(): string | null {
  const base = process.env.NEXT_PUBLIC_MARKDOWN_SHARE_URL ?? "";
  if (base === "") return null;
  try {
    const url = new URL(base);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    return url.origin;
  } catch {
    return null;
  }
}

export interface LiveProviderOptions {
  wsUrl: string;
  ydoc: Y.Doc;
  review: Y.Doc;
  awareness: Awareness;
  /** Channels this client may broadcast on (viewers: [1] only). */
  sendChannels: number[];
  onStatus(status: LiveStatus): void;
}

function randomColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = Math.imul(hash * 31 + name.charCodeAt(i), 1);
  }
  return `hsl(${((hash % 360) + 360) % 360} 70% 45%)`;
}

export function colorForName(name: string): string {
  return randomColor(name);
}

export class LiveProvider {
  private socket: WebSocket | null = null;
  private closed = false;
  private status: LiveStatus = "connecting";
  private readonly synced = new Set<number>();
  private reconnectDelay = 1000;
  private reconnectTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private pruneTimer: number | null = null;
  private readonly lastSeen = new Map<number, number>();
  private readonly statusListeners = new Set<(s: LiveStatus) => void>();

  constructor(private readonly options: LiveProviderOptions) {}

  get ydoc(): Y.Doc {
    return this.options.ydoc;
  }

  get review(): Y.Doc {
    return this.options.review;
  }

  get awareness(): Awareness {
    return this.options.awareness;
  }

  onStatus(cb: (s: LiveStatus) => void): () => void {
    this.statusListeners.add(cb);
    return () => {
      this.statusListeners.delete(cb);
    };
  }

  private setStatus(status: LiveStatus): void {
    if (this.status === status) return;
    if (this.status === "ended" || this.status === "expired") return;
    this.status = status;
    this.options.onStatus(status);
    for (const cb of this.statusListeners) cb(status);
  }

  connect(): void {
    this.closed = false;
    this.open();
  }

  private open(): void {
    if (this.closed) return;
    const socket = new WebSocket(this.options.wsUrl);
    socket.binaryType = "arraybuffer";
    this.socket = socket;

    socket.onopen = () => {
      this.reconnectDelay = 1000;
      socket.send(encodeFrame(CHANNEL_DOC, KIND_REQUEST, new Uint8Array(0)));
      socket.send(
        encodeFrame(CHANNEL_REVIEW, KIND_REQUEST, new Uint8Array(0))
      );
      this.startHeartbeat();
      this.startPruning();
    };

    socket.onmessage = (event: MessageEvent) => {
      if (!(event.data instanceof ArrayBuffer)) return;
      this.handleMessage(event.data);
    };

    socket.onclose = (event: CloseEvent) => {
      this.stopHeartbeat();
      this.stopPruning();
      if (this.closed) return;
      if (event.code === 4401 || event.code === 4404 || event.code === 4410) {
        this.setStatus("expired");
        return;
      }
      if (event.code === 1000) {
        this.setStatus("ended");
        return;
      }
      // Reconnect with backoff while still connecting/live.
      this.reconnectTimer = window.setTimeout(() => {
        this.reconnectTimer = null;
        this.reconnectDelay = Math.min(this.reconnectDelay * 2, 10000);
        this.open();
      }, this.reconnectDelay);
    };
  }

  private handleMessage(buffer: ArrayBuffer): void {
    if (buffer.byteLength < 2) return;
    const { channel, kind, payload } = decodeFrame(buffer);
    if (channel === CHANNEL_CONTROL) {
      if (kind === CONTROL_END) {
        this.closed = true;
        this.setStatus("ended");
        this.socket?.close(1000);
      }
      return;
    }
    if (channel === CHANNEL_DOC || channel === CHANNEL_REVIEW) {
      const doc = channel === CHANNEL_DOC ? this.ydoc : this.review;
      if (kind === KIND_REQUEST) {
        if (this.synced.has(channel)) {
          const full =
            channel === CHANNEL_DOC
              ? Y.encodeStateAsUpdate(this.ydoc)
              : Y.encodeStateAsUpdate(this.review);
          this.send(channel, KIND_UPDATE, full);
        }
        return;
      }
      if (kind === KIND_UPDATE) {
        Y.applyUpdate(doc, payload, "remote");
        this.synced.add(channel);
        this.setStatus("live");
      }
      return;
    }
    if (channel === CHANNEL_AWARENESS && kind === KIND_UPDATE) {
      applyAwarenessUpdate(this.awareness, payload, "remote");
      this.setStatus("live");
    }
  }

  private send(channel: number, kind: number, payload: Uint8Array): void {
    if (payload.length > LIMITS.liveMessageBytes) return;
    const socket = this.socket;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    socket.send(encodeFrame(channel, kind, payload));
  }

  sendDocUpdate(update: Uint8Array): void {
    if (!this.options.sendChannels.includes(CHANNEL_DOC)) return;
    this.send(CHANNEL_DOC, KIND_UPDATE, update);
  }

  sendReviewUpdate(update: Uint8Array): void {
    if (!this.options.sendChannels.includes(CHANNEL_REVIEW)) return;
    this.send(CHANNEL_REVIEW, KIND_UPDATE, update);
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = window.setInterval(() => {
      const update = encodeAwarenessUpdate(this.awareness, [
        this.awareness.clientID,
      ]);
      this.send(CHANNEL_AWARENESS, KIND_UPDATE, update);
    }, 15000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private startPruning(): void {
    this.stopPruning();
    this.pruneTimer = window.setInterval(() => {
      const now = Date.now();
      const stale: number[] = [];
      for (const [clientId, seen] of this.lastSeen) {
        if (
          now - seen > LIMITS.livePresenceStaleMs &&
          clientId !== this.awareness.clientID
        ) {
          stale.push(clientId);
        }
      }
      if (stale.length > 0) removeAwarenessStates(this.awareness, stale, "local");
    }, 5000);
    this.awareness.on("change", () => {
      const now = Date.now();
      for (const clientId of this.awareness.getStates().keys()) {
        this.lastSeen.set(clientId, now);
      }
    });
  }

  private stopPruning(): void {
    if (this.pruneTimer !== null) {
      window.clearInterval(this.pruneTimer);
      this.pruneTimer = null;
    }
  }

  /** Broadcast our presence (called after setLocalState). */
  broadcastPresence(): void {
    const update = encodeAwarenessUpdate(this.awareness, [
      this.awareness.clientID,
    ]);
    this.send(CHANNEL_AWARENESS, KIND_UPDATE, update);
  }

  endSession(): void {
    this.send(CHANNEL_CONTROL, CONTROL_END, new Uint8Array(0));
    this.closed = true;
    this.socket?.close(1000);
  }

  disconnect(): void {
    this.closed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.stopHeartbeat();
    this.stopPruning();
    this.setStatus("ended");
    this.socket?.close(1000);
    this.socket = null;
  }
}

export function randomCap(bytes = 16): string {
  const data = new Uint8Array(bytes);
  crypto.getRandomValues(data);
  let binary = "";
  for (let i = 0; i < data.length; i += 1) {
    binary += String.fromCharCode(data[i]);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}
