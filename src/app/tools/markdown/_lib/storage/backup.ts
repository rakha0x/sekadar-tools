import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import type { DocMeta, Folder, ReviewThread, SecretCipher } from "../types";
import type { SecretManifest } from "./secret";

export interface BackupDocEntry {
  id: string;
  path: string;
  meta: Omit<DocMeta, "threads">;
  threads: ReviewThread[];
}

export interface SerializedSecretManifest {
  salt: string;
  verifier: { iv: string; data: string };
}

export interface SerializedSecretCipher {
  id: string;
  iv: string;
  data: string;
}

export interface BackupManifest {
  version: 1;
  vaultId: string;
  folders: Folder[];
  docs: BackupDocEntry[];
  secret?: {
    manifest: SerializedSecretManifest;
    records: SerializedSecretCipher[];
  };
}

export interface ParsedBackup {
  manifest: BackupManifest;
  files: Map<string, string>;
}

const UNSAFE_FILENAME = /[\\/:*?"<>|]/g;

/** Replaces filesystem-unsafe characters; may return an empty string. */
export function sanitizeFilename(title: string): string {
  return title.replace(UNSAFE_FILENAME, "_");
}

/** Builds `<rootName>/<nested folder names>` for a folder id. */
export function folderPath(
  folderId: string | null,
  folders: Record<string, Folder>,
  rootName: string
): string {
  const segments: string[] = [];
  const guard = new Set<string>();
  let current = folderId;
  while (current !== null && folders[current] && !guard.has(current)) {
    guard.add(current);
    segments.unshift(sanitizeFilename(folders[current].name));
    current = folders[current].parentId;
  }
  return [rootName, ...segments].join("/");
}

/** ZIP path for a document's Markdown file. */
export function docMarkdownPath(doc: DocMeta, folders: Record<string, Folder>): string {
  const rootName = doc.root === "secret" ? "Secret Workspace" : "Workspace";
  const name = sanitizeFilename(doc.title) || "document";
  return `${folderPath(doc.folderId, folders, rootName)}/${name}.md`;
}

/** Returns `path`, or `path (2)`, `path (3)`, … when `path` is already taken. */
export function uniquePath(path: string, used: Set<string>): string {
  if (!used.has(path)) {
    used.add(path);
    return path;
  }
  const slash = path.lastIndexOf("/");
  const dot = path.lastIndexOf(".");
  const hasExt = dot > slash;
  const base = hasExt ? path.slice(0, dot) : path;
  const ext = hasExt ? path.slice(dot) : "";
  let index = 2;
  let candidate = `${base} (${index})${ext}`;
  while (used.has(candidate)) {
    index += 1;
    candidate = `${base} (${index})${ext}`;
  }
  used.add(candidate);
  return candidate;
}

export function zipEntries(entries: Record<string, Uint8Array>): Blob {
  return new Blob([zipSync(entries, { level: 6 })], { type: "application/zip" });
}

export function zipTextFiles(files: { path: string; text: string }[]): Blob {
  const entries: Record<string, Uint8Array> = {};
  for (const file of files) entries[file.path] = strToU8(file.text);
  return zipEntries(entries);
}

export function buildBackupZip(manifest: BackupManifest, files: { path: string; text: string }[]): Blob {
  const entries: Record<string, Uint8Array> = {
    "manifest.json": strToU8(JSON.stringify(manifest)),
  };
  for (const file of files) entries[file.path] = strToU8(file.text);
  return zipEntries(entries);
}

export function parseBackupZip(buffer: ArrayBuffer): ParsedBackup {
  const entries = unzipSync(new Uint8Array(buffer));
  const manifestBytes = entries["manifest.json"];
  if (!manifestBytes) throw new Error("Invalid backup: manifest.json is missing.");
  const manifest = JSON.parse(strFromU8(manifestBytes)) as BackupManifest;
  if (!manifest || manifest.version !== 1) throw new Error("Unsupported backup version.");
  const files = new Map<string, string>();
  for (const [name, bytes] of Object.entries(entries)) {
    if (name === "manifest.json") continue;
    files.set(name, strFromU8(bytes));
  }
  return { manifest, files };
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function serializeSecretManifest(manifest: SecretManifest): SerializedSecretManifest {
  return {
    salt: bytesToBase64(new Uint8Array(manifest.salt)),
    verifier: {
      iv: bytesToBase64(new Uint8Array(manifest.verifier.iv)),
      data: bytesToBase64(new Uint8Array(manifest.verifier.data)),
    },
  };
}

export function deserializeSecretManifest(manifest: SerializedSecretManifest): SecretManifest {
  return {
    salt: base64ToBytes(manifest.salt).buffer as ArrayBuffer,
    verifier: {
      iv: base64ToBytes(manifest.verifier.iv).buffer as ArrayBuffer,
      data: base64ToBytes(manifest.verifier.data).buffer as ArrayBuffer,
    },
  };
}

export function serializeSecretCipher(record: SecretCipher): SerializedSecretCipher {
  return {
    id: record.id,
    iv: bytesToBase64(new Uint8Array(record.iv)),
    data: bytesToBase64(new Uint8Array(record.data)),
  };
}

export function deserializeSecretCipher(record: SerializedSecretCipher): SecretCipher {
  return {
    id: record.id,
    iv: base64ToBytes(record.iv).buffer as ArrayBuffer,
    data: base64ToBytes(record.data).buffer as ArrayBuffer,
  };
}