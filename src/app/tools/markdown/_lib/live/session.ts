import * as Y from "yjs";
import { Awareness } from "y-protocols/awareness";
import type { ReviewThread } from "../types";
import { LIMITS } from "../constants";
import { LiveProvider, colorForName, randomCap, wsBase } from "./provider";

export type { LiveStatus } from "./provider";

export interface LiveSession {
  role: "host" | "edit" | "view";
  roomId: string;
  ydoc: Y.Doc;
  ytext: Y.Text;
  review: Y.Doc;
  awareness: Awareness;
  inviteUrl(mode: "edit" | "view"): string;
  end(): void;
  leave(): void;
  onStatus(cb: (s: "connecting" | "live" | "expired" | "ended") => void): () => void;
}

export class LiveError extends Error {
  constructor(message?: string) {
    super(message ?? "Live session unavailable");
    this.name = "LiveError";
  }
}

export function isLiveAvailable(): boolean {
  return wsBase() !== null;
}

function createDocs(text: string, threads: ReviewThread[]): {
  ydoc: Y.Doc;
  ytext: Y.Text;
  review: Y.Doc;
} {
  const ydoc = new Y.Doc();
  const ytext = ydoc.getText("md");
  ytext.insert(0, text);
  const review = new Y.Doc();
  const map = review.getMap<string>("threads");
  for (const thread of threads) {
    map.set(thread.id, JSON.stringify(thread));
  }
  return { ydoc, ytext, review };
}

function createAwareness(ydoc: Y.Doc, name: string): Awareness {
  const awareness = new Awareness(ydoc);
  awareness.setLocalStateField("user", { name, color: colorForName(name) });
  return awareness;
}

function buildWsUrl(
  roomId: string,
  cap: string,
  create?: { hostCap: string; editCap: string; viewCap: string }
): string {
  const base = wsBase();
  if (!base) throw new LiveError("Set NEXT_PUBLIC_MARKDOWN_SHARE_URL to enable Live Share");
  const params = new URLSearchParams({ cap });
  if (create) {
    params.set("create", "1");
    params.set("hostCap", create.hostCap);
    params.set("editCap", create.editCap);
    params.set("viewCap", create.viewCap);
  }
  return `${base}/live-room/${encodeURIComponent(roomId)}?${params.toString()}`;
}

export async function startLive(o: {
  docId: string;
  text: string;
  threads: ReviewThread[];
  name: string;
}): Promise<LiveSession> {
  void o.docId;
  const ws = wsBase();
  if (!ws) throw new LiveError("Set NEXT_PUBLIC_MARKDOWN_SHARE_URL to enable Live Share");
  const roomId = randomCap(16);
  const hostCap = randomCap(16);
  const editCap = randomCap(16);
  const viewCap = randomCap(16);
  const { ydoc, ytext, review } = createDocs(o.text, o.threads);
  const awareness = createAwareness(ydoc, o.name);
  const provider = new LiveProvider({
    wsUrl: buildWsUrl(roomId, hostCap, { hostCap, editCap, viewCap }),
    ydoc,
    review,
    awareness,
    sendChannels: [0, 1],
    onStatus: () => undefined,
  });
  const session = makeSession({
    role: "host",
    roomId,
    ydoc,
    ytext,
    review,
    awareness,
    provider,
    caps: { editCap, viewCap },
  });
  provider.connect();
  ydoc.on("update", (update: Uint8Array, origin: unknown) => {
    if (origin === "remote") return;
    provider.sendDocUpdate(update);
  });
  review.on("update", (update: Uint8Array, origin: unknown) => {
    if (origin === "remote") return;
    provider.sendReviewUpdate(update);
  });
  return session;
}

export async function joinLive(o: {
  roomId: string;
  cap: string;
  name: string;
}): Promise<LiveSession> {
  const ws = wsBase();
  if (!ws) throw new LiveError("Set NEXT_PUBLIC_MARKDOWN_SHARE_URL to enable Live Share");
  // Role is implied by which capability the URL carries; the Worker
  // authoritative role check happens on connect. Default to view until live.
  const { ydoc, ytext, review } = createDocs("", []);
  const awareness = createAwareness(ydoc, o.name);
  const provider = new LiveProvider({
    wsUrl: buildWsUrl(o.roomId, o.cap),
    ydoc,
    review,
    awareness,
    sendChannels: [1],
    onStatus: () => undefined,
  });
  const session = makeSession({
    role: "edit",
    roomId: o.roomId,
    ydoc,
    ytext,
    review,
    awareness,
    provider,
    caps: null,
  });
  provider.connect();
  const joined = await waitForLive(provider, LIMITS.liveJoinWaitMs);
  if (!joined) {
    provider.disconnect();
    throw new LiveError("Live session unavailable");
  }
  ydoc.on("update", (update: Uint8Array, origin: unknown) => {
    if (origin === "remote") return;
    provider.sendDocUpdate(update);
  });
  review.on("update", (update: Uint8Array, origin: unknown) => {
    if (origin === "remote") return;
    provider.sendReviewUpdate(update);
  });
  return session;
}

function waitForLive(provider: LiveProvider, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    let done = false;
    const timer = window.setTimeout(() => {
      if (!done) {
        done = true;
        off();
        resolve(false);
      }
    }, timeoutMs);
    const off = provider.onStatus((status) => {
      if (status === "live" || status === "ended" || status === "expired") {
        if (!done) {
          done = true;
          window.clearTimeout(timer);
          resolve(status === "live");
        }
      }
    });
    void off;
  });
}

function makeSession(o: {
  role: "host" | "edit" | "view";
  roomId: string;
  ydoc: Y.Doc;
  ytext: Y.Text;
  review: Y.Doc;
  awareness: Awareness;
  provider: LiveProvider;
  caps: { editCap: string; viewCap: string } | null;
}): LiveSession {
  const { role, roomId, ydoc, ytext, review, awareness, provider, caps } = o;
  return {
    role,
    roomId,
    ydoc,
    ytext,
    review,
    awareness,
    inviteUrl(mode: "edit" | "view"): string {
      const cap = mode === "edit" ? caps?.editCap : caps?.viewCap;
      const origin = window.location.origin;
      return `${origin}/tools/markdown#live=${roomId}.${mode}.${cap ?? ""}`;
    },
    end(): void {
      provider.endSession();
    },
    leave(): void {
      provider.disconnect();
    },
    onStatus(cb): () => void {
      return provider.onStatus(cb);
    },
  };
}
