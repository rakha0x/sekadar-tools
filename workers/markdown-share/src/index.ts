import type { Env } from "./live-room";

export { LiveRoom } from "./live-room";

/* -------------------------------------------------------------------------- */
/* Constants                                                                   */
/* -------------------------------------------------------------------------- */

const SHARE_ID_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
const SHARE_ID_RE = /^[2-9a-hj-km-np-z]{10}$/;
const MEDIA_ID_RE = /^[0-9a-f]{32}$/;
const ROOM_ID_RE = /^[A-Za-z0-9_-]{16,32}$/;
const CAP_RE = /^[A-Za-z0-9_-]{22,}$/;
const LOCALHOST_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

const MAX_SHARE_CONTENT = 8_000_000;
const SHARE_TTL_SECONDS = 7_776_000;
const MEDIA_TTL_SECONDS = 7_776_000;
const MAX_KV_VALUE_BYTES = 24 * 1024 * 1024;

const MEDIA_LIMITS: Record<string, number> = {
  "image/png": 300 * 1024,
  "image/jpeg": 300 * 1024,
  "image/webp": 300 * 1024,
  "image/gif": 5 * 1024 * 1024,
  "video/mp4": 10 * 1024 * 1024,
  "video/webm": 10 * 1024 * 1024,
  "video/ogg": 10 * 1024 * 1024,
};

interface ShareRecord {
  content: string;
  mode: "view" | "edit";
  title: string;
  createdAt: number;
  size: number;
  deleteTokenHash: string;
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

function base64url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sha256Hex(input: string | ArrayBuffer): Promise<string> {
  const data = typeof input === "string" ? new TextEncoder().encode(input) : input;
  const digest = await crypto.subtle.digest("SHA-256", data);
  const bytes = new Uint8Array(digest);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, "0");
  return hex;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function randomShareId(): string {
  const bytes = randomBytes(10);
  let id = "";
  for (let i = 0; i < 10; i++) id += SHARE_ID_ALPHABET[bytes[i] % SHARE_ID_ALPHABET.length];
  return id;
}

/* -------------------------------------------------------------------------- */
/* CORS                                                                        */
/* -------------------------------------------------------------------------- */

interface OriginCheck {
  allowed: boolean;
  origin: string | null;
}

function checkOrigin(request: Request, env: Env): OriginCheck {
  const origin = request.headers.get("Origin");
  if (origin === null) return { allowed: true, origin: null };
  if (origin === "null") return { allowed: true, origin: "null" };
  const allowed = env.ALLOWED_ORIGINS.split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (allowed.includes(origin) || LOCALHOST_ORIGIN_RE.test(origin)) return { allowed: true, origin };
  return { allowed: false, origin };
}

function corsHeaders(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = { Vary: "Origin" };
  if (origin !== null) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

function jsonResponse(
  data: unknown,
  status: number,
  origin: string | null,
  extra: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...corsHeaders(origin),
      ...extra,
    },
  });
}

function emptyResponse(status: number, origin: string | null, extra: Record<string, string> = {}): Response {
  return new Response(null, { status, headers: { ...corsHeaders(origin), ...extra } });
}

/* -------------------------------------------------------------------------- */
/* Share snapshots                                                             */
/* -------------------------------------------------------------------------- */

async function handleShareCreate(request: Request, env: Env, origin: string | null): Promise<Response> {
  const raw = await request.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400, origin);
  }
  if (parsed === null || typeof parsed !== "object") {
    return jsonResponse({ error: "invalid_body" }, 400, origin);
  }

  const body = parsed as Record<string, unknown>;
  const { content, mode, title } = body;
  if (typeof content !== "string" || (mode !== "view" && mode !== "edit") || typeof title !== "string") {
    return jsonResponse({ error: "invalid_body" }, 400, origin);
  }
  if (content.length > MAX_SHARE_CONTENT) {
    return jsonResponse({ error: "too_large" }, 413, origin);
  }
  if (new TextEncoder().encode(content).byteLength > MAX_KV_VALUE_BYTES) {
    return jsonResponse({ error: "too_large" }, 413, origin);
  }

  let id = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    const candidate = randomShareId();
    if ((await env.SHARE_KV.get("share:" + candidate)) === null) {
      id = candidate;
      break;
    }
  }
  if (id === "") return jsonResponse({ error: "id_conflict" }, 503, origin);

  const deleteToken = base64url(randomBytes(32));
  const record: ShareRecord = {
    content,
    mode,
    title,
    createdAt: Date.now(),
    size: content.length,
    deleteTokenHash: await sha256Hex(deleteToken),
  };
  try {
    await env.SHARE_KV.put("share:" + id, JSON.stringify(record), { expirationTtl: SHARE_TTL_SECONDS });
  } catch {
    return jsonResponse({ error: "too_large" }, 413, origin);
  }
  return jsonResponse({ id, deleteToken }, 201, origin);
}

async function handleShareGet(id: string, env: Env, origin: string | null): Promise<Response> {
  if (!SHARE_ID_RE.test(id)) return jsonResponse({ error: "not_found" }, 404, origin);
  const record = await env.SHARE_KV.get<ShareRecord>("share:" + id, "json");
  if (record === null) return jsonResponse({ error: "not_found" }, 404, origin);
  return jsonResponse(
    { content: record.content, mode: record.mode, title: record.title, createdAt: record.createdAt },
    200,
    origin,
  );
}

async function handleShareDelete(request: Request, id: string, env: Env, origin: string | null): Promise<Response> {
  if (!SHARE_ID_RE.test(id)) return jsonResponse({ error: "not_found" }, 404, origin);
  const record = await env.SHARE_KV.get<ShareRecord>("share:" + id, "json");
  if (record === null) return jsonResponse({ error: "not_found" }, 404, origin);
  const token = request.headers.get("x-delete-token");
  if (token === null || !constantTimeEqual(await sha256Hex(token), record.deleteTokenHash)) {
    return jsonResponse({ error: "forbidden" }, 403, origin);
  }
  await env.SHARE_KV.delete("share:" + id);
  return emptyResponse(204, origin);
}

/* -------------------------------------------------------------------------- */
/* Media storage                                                               */
/* -------------------------------------------------------------------------- */

async function handleMediaPut(request: Request, env: Env, origin: string | null): Promise<Response> {
  const contentType = (request.headers.get("Content-Type") ?? "").split(";")[0].trim().toLowerCase();
  const limit = MEDIA_LIMITS[contentType];
  if (limit === undefined) return jsonResponse({ error: "unsupported_media_type" }, 415, origin);

  const bytes = await request.arrayBuffer();
  if (bytes.byteLength === 0) return jsonResponse({ error: "empty_body" }, 400, origin);
  if (bytes.byteLength > limit) return jsonResponse({ error: "too_large" }, 413, origin);

  const id = (await sha256Hex(bytes)).slice(0, 32);
  await env.SHARE_KV.put("media:" + id, bytes, {
    metadata: { contentType },
    expirationTtl: MEDIA_TTL_SECONDS,
  });
  const base = new URL(request.url).origin;
  return jsonResponse({ url: base + "/api/media/" + id }, 200, origin);
}

async function handleMediaGet(id: string, env: Env): Promise<Response> {
  const baseHeaders: Record<string, string> = {
    "Access-Control-Allow-Origin": "*",
    "X-Content-Type-Options": "nosniff",
  };
  if (!MEDIA_ID_RE.test(id)) return new Response("Not Found", { status: 404, headers: baseHeaders });

  const stored = await env.SHARE_KV.getWithMetadata<{ contentType?: string }>("media:" + id, "arrayBuffer");
  if (stored.value === null) return new Response("Not Found", { status: 404, headers: baseHeaders });

  return new Response(stored.value, {
    status: 200,
    headers: {
      "Content-Type": stored.metadata?.contentType ?? "application/octet-stream",
      "Cache-Control": "public, max-age=86400",
      ...baseHeaders,
    },
  });
}

/* -------------------------------------------------------------------------- */
/* Live Share (forwarded to the LiveRoom Durable Object)                       */
/* -------------------------------------------------------------------------- */

async function handleLiveRoom(request: Request, env: Env, origin: string | null, roomId: string): Promise<Response> {
  if (!ROOM_ID_RE.test(roomId)) return jsonResponse({ error: "invalid_room" }, 400, origin);

  const upgrade = request.headers.get("Upgrade");
  if (upgrade === null || upgrade.toLowerCase() !== "websocket") {
    return jsonResponse({ error: "expected_websocket" }, 426, origin);
  }

  const url = new URL(request.url);
  if (url.searchParams.get("create") === "1") {
    const caps = [url.searchParams.get("hostCap"), url.searchParams.get("editCap"), url.searchParams.get("viewCap")];
    if (caps.some((cap) => cap === null || !CAP_RE.test(cap))) {
      return jsonResponse({ error: "invalid_capabilities" }, 400, origin);
    }
  } else {
    const cap = url.searchParams.get("cap");
    if (cap === null || !CAP_RE.test(cap)) return jsonResponse({ error: "missing_capability" }, 400, origin);
  }

  const stub = env.LIVE_ROOMS.get(env.LIVE_ROOMS.idFromName(roomId));
  return stub.fetch(request);
}

/* -------------------------------------------------------------------------- */
/* Router                                                                      */
/* -------------------------------------------------------------------------- */

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const pathname = new URL(request.url).pathname;
    const originCheck = checkOrigin(request, env);
    const isApi = pathname.startsWith("/api/");
    const isLive = pathname.startsWith("/live-room/");

    if (request.method === "OPTIONS") {
      if (!originCheck.allowed) return new Response("Forbidden", { status: 403 });
      return emptyResponse(204, originCheck.origin, {
        "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
        "Access-Control-Allow-Headers": "content-type,x-delete-token",
        "Access-Control-Max-Age": "86400",
      });
    }

    // Media is public (CORS *) so exported HTML can embed it from any origin.
    const mediaMatch = /^\/api\/media\/([^/]+)$/.exec(pathname);
    if (mediaMatch && request.method === "GET") return handleMediaGet(mediaMatch[1], env);

    if (!originCheck.allowed && (isApi || isLive)) {
      return new Response("Forbidden", { status: 403 });
    }

    if (isLive) {
      return handleLiveRoom(request, env, originCheck.origin, pathname.slice("/live-room/".length));
    }

    if (pathname === "/api/share") {
      if (request.method === "POST") return handleShareCreate(request, env, originCheck.origin);
      return jsonResponse({ error: "method_not_allowed" }, 405, originCheck.origin);
    }

    const shareMatch = /^\/api\/share\/([^/]+)$/.exec(pathname);
    if (shareMatch) {
      if (request.method === "GET") return handleShareGet(shareMatch[1], env, originCheck.origin);
      if (request.method === "DELETE") return handleShareDelete(request, shareMatch[1], env, originCheck.origin);
      return jsonResponse({ error: "method_not_allowed" }, 405, originCheck.origin);
    }

    if (pathname === "/api/media") {
      if (request.method === "PUT") return handleMediaPut(request, env, originCheck.origin);
      return jsonResponse({ error: "method_not_allowed" }, 405, originCheck.origin);
    }

    return jsonResponse({ error: "not_found" }, 404, originCheck.origin);
  },
};
