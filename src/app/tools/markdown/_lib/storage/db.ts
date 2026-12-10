import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { DB_NAME, DB_VERSION } from "../constants";
import type { DocMeta, Folder, SecretCipher, TrashRecord } from "../types";

export class StorageUnavailableError extends Error {
  constructor(message = "IndexedDB is unavailable in this browser session.") {
    super(message);
    this.name = "StorageUnavailableError";
  }
}

export interface ContentRecord {
  id: string;
  text: string;
}

export interface MarkdownDB extends DBSchema {
  documents: { key: string; value: DocMeta };
  contents: { key: string; value: ContentRecord };
  folders: { key: string; value: Folder };
  secretRecords: { key: string; value: SecretCipher };
  trash: { key: string; value: TrashRecord };
  metadata: { key: string; value: unknown };
}

export type MarkdownDatabase = IDBPDatabase<MarkdownDB>;

let dbPromise: Promise<MarkdownDatabase> | null = null;

async function open(): Promise<MarkdownDatabase> {
  if (typeof indexedDB === "undefined") {
    throw new StorageUnavailableError("IndexedDB is not available in this environment.");
  }
  try {
    return await openDB<MarkdownDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("documents")) db.createObjectStore("documents", { keyPath: "id" });
        if (!db.objectStoreNames.contains("contents")) db.createObjectStore("contents", { keyPath: "id" });
        if (!db.objectStoreNames.contains("folders")) db.createObjectStore("folders", { keyPath: "id" });
        if (!db.objectStoreNames.contains("secretRecords")) db.createObjectStore("secretRecords", { keyPath: "id" });
        if (!db.objectStoreNames.contains("trash")) db.createObjectStore("trash", { keyPath: "id" });
        if (!db.objectStoreNames.contains("metadata")) db.createObjectStore("metadata");
      },
    });
  } catch (err) {
    dbPromise = null;
    throw new StorageUnavailableError(err instanceof Error ? err.message : undefined);
  }
}

export function getDB(): Promise<MarkdownDatabase> {
  if (!dbPromise) dbPromise = open();
  return dbPromise;
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const db = await getDB();
  return (await db.get("metadata", key)) as T | undefined;
}

export async function putMeta(key: string, value: unknown): Promise<void> {
  const db = await getDB();
  await db.put("metadata", value, key);
}

export async function deleteMeta(key: string): Promise<void> {
  const db = await getDB();
  await db.delete("metadata", key);
}