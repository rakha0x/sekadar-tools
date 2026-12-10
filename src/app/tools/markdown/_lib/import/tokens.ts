import { LIMITS } from "../constants";
import { getMeta, putMeta } from "../storage/db";

export interface GithubToken {
  id: string;
  name: string;
  createdAt: number;
}

// Persisted record: the token value is AES-GCM encrypted with a random
// 256-bit key that is stored alongside it in the same record. The key is
// extractable, so this is obfuscation-at-rest against casual inspection,
// NOT a cryptographic boundary — any same-origin script on this device can
// read the token. The UI copy states "Stored on this device".
interface StoredTokenRecord {
  id: string;
  name: string;
  createdAt: number;
  keyB64: string;
  ivB64: string;
  dataB64: string;
}

const STORAGE_KEY = "githubTokens";

async function readStore(): Promise<StoredTokenRecord[]> {
  return (await getMeta<StoredTokenRecord[]>(STORAGE_KEY)) ?? [];
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** List stored tokens (values stay encrypted; use `getTokenValue`). */
export async function listTokens(): Promise<GithubToken[]> {
  const records = await readStore();
  return records.map((r) => ({ id: r.id, name: r.name, createdAt: r.createdAt }));
}

/**
 * Validate a token against `GET https://api.github.com/user` and store it.
 * Nothing is persisted when validation fails.
 */
export async function addToken(name: string, token: string): Promise<GithubToken> {
  const trimmedName = name.trim();
  if (trimmedName.length === 0) throw new Error("Give the token a name.");
  if (trimmedName.length > LIMITS.githubTokenNameChars) {
    throw new Error(
      `The token name is limited to ${LIMITS.githubTokenNameChars} characters.`,
    );
  }
  const value = token.trim();
  if (value.length === 0) throw new Error("Enter an access token.");

  const records = await readStore();
  if (records.length >= LIMITS.githubTokens) {
    throw new Error(`You already have ${LIMITS.githubTokens} access tokens.`);
  }

  const response = await fetch("https://api.github.com/user", {
    headers: {
      Authorization: `Bearer ${value}`,
      Accept: "application/vnd.github+json",
    },
  });
  if (response.status === 401) {
    throw new Error("GitHub rejected this access token.");
  }
  if (!response.ok) {
    throw new Error(
      `Could not verify the access token (status ${response.status}).`,
    );
  }

  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"],
  );
  const rawKey = new Uint8Array(await crypto.subtle.exportKey("raw", key));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(value),
  );

  const record: StoredTokenRecord = {
    id: crypto.randomUUID(),
    name: trimmedName,
    createdAt: Date.now(),
    keyB64: bytesToBase64(rawKey),
    ivB64: bytesToBase64(iv),
    dataB64: bytesToBase64(new Uint8Array(data)),
  };
  records.push(record);
  await putMeta(STORAGE_KEY, records);
  return { id: record.id, name: record.name, createdAt: record.createdAt };
}

/** Remove a stored token. No-op when the id is unknown. */
export async function removeToken(id: string): Promise<void> {
  const records = await readStore();
  const kept = records.filter((r) => r.id !== id);
  if (kept.length === records.length) return;
  await putMeta(STORAGE_KEY, kept);
}

/** Decrypt and return a stored token, or null when missing or unreadable. */
export async function getTokenValue(id: string): Promise<string | null> {
  const records = await readStore();
  const record = records.find((r) => r.id === id);
  if (!record) return null;
  try {
    const key = await crypto.subtle.importKey(
      "raw",
      base64ToBytes(record.keyB64),
      "AES-GCM",
      false,
      ["decrypt"],
    );
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: base64ToBytes(record.ivB64) },
      key,
      base64ToBytes(record.dataB64),
    );
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}
