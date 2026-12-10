import { strFromU8, strToU8, unzlibSync, zlibSync } from "fflate";
import { LIMITS, SHARE_BASE } from "../constants";

const SHARE_PATH = "/tools/markdown";
const MAX_URL_LENGTH = 8_000;

export type ShareErrorCode = "unconfigured" | "network" | "expired";

export class ShareError extends Error {
  readonly code: ShareErrorCode;

  constructor(code: ShareErrorCode, message?: string) {
    super(message ?? `Share snapshot failed (${code})`);
    this.name = "ShareError";
    this.code = code;
  }
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(input: string): Uint8Array {
  const b64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = b64.length % 4;
  const padded = pad === 0 ? b64 : b64 + "=".repeat(4 - pad);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Produce a shareable link for a document.
 *
 * Small documents are kept entirely in the URL (zlib → base64url in the hash)
 * so they work with no backend. Anything larger is stored on the share Worker
 * and the link points at its server-side id.
 */
export async function createSnapshot(o: {
  title: string;
  text: string;
  mode: "view" | "edit";
}): Promise<{ url: string; stored: boolean }> {
  const { title, text, mode } = o;
  const bytes = new TextEncoder().encode(text).length;
  const origin = window.location.origin;

  if (bytes < LIMITS.snapshotInlineBytes) {
    const encoded = toBase64Url(zlibSync(strToU8(text)));
    const url = `${origin}${SHARE_PATH}#share=${encoded}&mode=${mode}&title=${encodeURIComponent(title)}`;
    if (url.length <= MAX_URL_LENGTH) {
      return { url, stored: false };
    }
  }

  if (SHARE_BASE === "") {
    throw new ShareError("unconfigured", "Large snapshots need NEXT_PUBLIC_MARKDOWN_SHARE_URL");
  }

  let res: Response;
  try {
    res = await fetch(`${SHARE_BASE}/api/share`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: text, mode, title }),
    });
  } catch {
    throw new ShareError("network", "Could not reach the share service");
  }
  if (!res.ok) {
    if (res.status === 413 || res.status === 400) {
      throw new ShareError("expired", "Document is too large to store");
    }
    throw new ShareError("network", `Share request failed (${res.status})`);
  }
  const body = (await res.json()) as { id?: string };
  if (!body.id) throw new ShareError("network", "Share service returned no id");
  return { url: `${origin}${SHARE_PATH}#id=${body.id}`, stored: true };
}

/**
 * Resolve a `location.hash` produced by {@link createSnapshot} back into a
 * document. Returns `null` when the hash carries no snapshot, the payload
 * cannot be decoded, or the stored document is gone / unreachable.
 */
export async function parseShareHash(
  hash: string
): Promise<{ title: string; text: string; mode: "view" | "edit" } | null> {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const mode: "view" | "edit" = params.get("mode") === "edit" ? "edit" : "view";

  const encoded = params.get("share");
  if (encoded) {
    try {
      const text = strFromU8(unzlibSync(fromBase64Url(encoded)));
      return { title: params.get("title") ?? "", text, mode };
    } catch {
      return null;
    }
  }

  const id = params.get("id");
  if (id) {
    if (SHARE_BASE === "") return null;
    let res: Response;
    try {
      res = await fetch(`${SHARE_BASE}/api/share/${encodeURIComponent(id)}`);
    } catch {
      return null;
    }
    if (!res.ok) return null; // 404 / expired
    const body = (await res.json()) as { title?: string; content?: string; mode?: "view" | "edit" };
    return {
      title: body.title ?? "",
      text: body.content ?? "",
      mode: body.mode === "edit" ? "edit" : "view",
    };
  }

  return null;
}
