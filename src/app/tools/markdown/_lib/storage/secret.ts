import type { DocMeta, Folder, SecretCipher } from "../types";

const PBKDF2_ITERATIONS = 310_000;
const VERIFIER_PLAINTEXT = "md-secret-v1";
const SALT_BYTES = 16;
const IV_BYTES = 12;

/** Fixed record id inside `secretRecords` that holds the encrypted folder list. */
export const SECRET_FOLDERS_ID = "__folders__";

export interface SecretCipherParts {
  iv: ArrayBuffer;
  data: ArrayBuffer;
}

export interface SecretManifest {
  salt: ArrayBuffer;
  verifier: SecretCipherParts;
}

export interface SecretDocPayload {
  meta: DocMeta;
  text: string;
}

export interface SecretFoldersPayload {
  folders: Folder[];
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

let sessionKey: CryptoKey | null = null;

export function getSessionKey(): CryptoKey | null {
  return sessionKey;
}

export function setSessionKey(key: CryptoKey | null): void {
  sessionKey = key;
}

export async function deriveKey(password: string, salt: ArrayBuffer): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, [
    "deriveKey",
  ]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

async function encryptBytes(key: CryptoKey, bytes: BufferSource): Promise<SecretCipherParts> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, bytes);
  return { iv: iv.buffer as ArrayBuffer, data };
}

async function decryptBytes(key: CryptoKey, iv: ArrayBuffer, data: ArrayBuffer): Promise<ArrayBuffer> {
  return crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data);
}

/** Derives a fresh key from `password` and builds a manifest whose verifier proves future unlocks. */
export async function createSecretManifest(
  password: string
): Promise<{ key: CryptoKey; manifest: SecretManifest }> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES)).buffer as ArrayBuffer;
  const key = await deriveKey(password, salt);
  const verifier = await encryptBytes(key, encoder.encode(VERIFIER_PLAINTEXT));
  return { key, manifest: { salt, verifier } };
}

/** Returns the derived key when `password` matches the manifest, otherwise `null`. */
export async function verifySecretManifest(
  password: string,
  manifest: SecretManifest
): Promise<CryptoKey | null> {
  const key = await deriveKey(password, manifest.salt);
  try {
    const plain = await decryptBytes(key, manifest.verifier.iv, manifest.verifier.data);
    return decoder.decode(plain) === VERIFIER_PLAINTEXT ? key : null;
  } catch {
    return null;
  }
}

export async function encryptSecretRecord<T>(key: CryptoKey, id: string, value: T): Promise<SecretCipher> {
  const { iv, data } = await encryptBytes(key, encoder.encode(JSON.stringify(value)));
  return { id, iv, data };
}

export async function decryptSecretRecord<T>(key: CryptoKey, record: SecretCipher): Promise<T> {
  const plain = await decryptBytes(key, record.iv, record.data);
  return JSON.parse(decoder.decode(plain)) as T;
}