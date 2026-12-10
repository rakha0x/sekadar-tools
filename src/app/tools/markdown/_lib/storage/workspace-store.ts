import type {
  DocMeta,
  DocRecord,
  Folder,
  Root,
  SecretCipher,
  TrashRecord,
} from "../types";
import { LS, LIMITS } from "../constants";
import { welcomeMarkdown } from "../../_content/welcome";
import {
  StorageUnavailableError,
  deleteMeta,
  getDB,
  getMeta,
  putMeta,
} from "./db";
import {
  SECRET_FOLDERS_ID,
  createSecretManifest,
  decryptSecretRecord,
  encryptSecretRecord,
  getSessionKey,
  setSessionKey,
  verifySecretManifest,
  type SecretDocPayload,
  type SecretFoldersPayload,
  type SecretManifest,
} from "./secret";
import {
  buildBackupZip,
  deserializeSecretCipher,
  deserializeSecretManifest,
  docMarkdownPath,
  parseBackupZip,
  serializeSecretCipher,
  serializeSecretManifest,
  uniquePath,
  zipTextFiles,
  type BackupDocEntry,
  type BackupManifest,
} from "./backup";

export interface WorkspaceState {
  ready: boolean;
  docs: Record<string, DocMeta>;
  folders: Record<string, Folder>;
  privateMode: boolean;
  secretUnlocked: boolean;
  secretExists: boolean;
  saving: boolean;
}

export interface BackupOptions {
  includeSecret: boolean;
}

let state: WorkspaceState = {
  ready: false,
  docs: {},
  folders: {},
  privateMode: false,
  secretUnlocked: false,
  secretExists: false,
  saving: false,
};

const listeners = new Set<() => void>();
const textCache = new Map<string, string>();
const textTimers = new Map<string, number>();
const pendingText = new Map<string, string>();

let untitled = 0;

function emit(): void {
  for (const listener of listeners) listener();
}

function uid(): string {
  const webCrypto = crypto as Crypto & { randomUUID?: () => string };
  if (typeof webCrypto.randomUUID === "function") return webCrypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let hex = "";
  for (const byte of bytes) hex += byte.toString(16).padStart(2, "0");
  return hex;
}

function firstRunSeen(): boolean {
  if (typeof localStorage === "undefined") return false;
  return localStorage.getItem(LS.seenReleaseNotes) !== null;
}

function isValidTrash(record: unknown): record is TrashRecord {
  if (!record || typeof record !== "object") return false;
  const candidate = record as Partial<TrashRecord>;
  return (
    (candidate.kind === "doc" || candidate.kind === "secret-doc") &&
    typeof candidate.deletedAt === "number" &&
    candidate.payload !== undefined &&
    candidate.payload !== null
  );
}

function currentUntitled(): number {
  if (untitled > 0) return untitled;
  if (typeof localStorage !== "undefined") {
    const raw = localStorage.getItem(LS.untitledCounter);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    if (Number.isFinite(parsed) && parsed >= 0) untitled = parsed;
  }
  return untitled;
}

function nextUntitled(): string {
  untitled = currentUntitled() + 1;
  if (!state.privateMode && typeof localStorage !== "undefined") {
    localStorage.setItem(LS.untitledCounter, String(untitled));
  }
  return `Untitled ${untitled}`;
}

function collectFolderSubtree(folders: Record<string, Folder>, rootId: string): Set<string> {
  const result = new Set<string>([rootId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const folder of Object.values(folders)) {
      if (folder.parentId !== null && result.has(folder.parentId) && !result.has(folder.id)) {
        result.add(folder.id);
        changed = true;
      }
    }
  }
  return result;
}

async function writeStoredDoc(doc: DocMeta, text: string): Promise<void> {
  const db = await getDB();
  if (doc.root === "secret") {
    const key = getSessionKey();
    if (!key) throw new Error("Secret Workspace is locked.");
    await db.put("secretRecords", await encryptSecretRecord<SecretDocPayload>(key, doc.id, { meta: doc, text }));
  } else {
    await db.put("documents", doc);
    await db.put("contents", { id: doc.id, text });
  }
}

async function removeStoredDoc(id: string, root: Root): Promise<void> {
  const db = await getDB();
  if (root === "secret") {
    await db.delete("secretRecords", id);
  } else {
    await db.delete("documents", id);
    await db.delete("contents", id);
  }
}

async function persistDocMeta(doc: DocMeta): Promise<void> {
  if (state.privateMode) return;
  try {
    const db = await getDB();
    if (doc.root === "secret") {
      const key = getSessionKey();
      if (!key) return;
      const text = await loadText(doc.id);
      await db.put("secretRecords", await encryptSecretRecord<SecretDocPayload>(key, doc.id, { meta: doc, text }));
    } else {
      await db.put("documents", doc);
    }
  } catch (err) {
    console.error("Failed to persist document metadata", err);
  }
}

async function persistSecretFolders(folders: Record<string, Folder>): Promise<void> {
  if (state.privateMode) return;
  const key = getSessionKey();
  if (!key) return;
  const secretFolders = Object.values(folders).filter((folder) => folder.root === "secret");
  const db = await getDB();
  await db.put(
    "secretRecords",
    await encryptSecretRecord<SecretFoldersPayload>(key, SECRET_FOLDERS_ID, { folders: secretFolders })
  );
}

async function loadText(id: string): Promise<string> {
  const cached = textCache.get(id);
  if (cached !== undefined) return cached;
  const doc = state.docs[id];
  if (doc && doc.root === "secret") {
    const key = getSessionKey();
    if (key) {
      const cipher = await (await getDB()).get("secretRecords", id);
      if (cipher) {
        const payload = await decryptSecretRecord<SecretDocPayload>(key, cipher);
        textCache.set(id, payload.text);
        return payload.text;
      }
    }
    return "";
  }
  const record = await (await getDB()).get("contents", id);
  const text = record ? record.text : "";
  textCache.set(id, text);
  return text;
}

function scheduleTextSave(id: string, text: string): void {
  textCache.set(id, text);
  const doc = state.docs[id];
  if (doc) {
    state = { ...state, docs: { ...state.docs, [id]: { ...doc, updatedAt: Date.now() } }, saving: true };
  } else {
    state = { ...state, saving: true };
  }
  emit();
  pendingText.set(id, text);
  const existing = textTimers.get(id);
  window.clearTimeout(existing);
  textTimers.set(
    id,
    window.setTimeout(() => {
      void flushText(id);
    }, 400)
  );
}

async function flushText(id: string): Promise<void> {
  textTimers.delete(id);
  const text = pendingText.get(id);
  if (text === undefined) return;
  pendingText.delete(id);
  const doc = state.docs[id];
  if (doc && !state.privateMode) {
    try {
      await writeStoredDoc(doc, text);
    } catch (err) {
      console.error("Failed to persist document text", err);
    }
  }
  if (pendingText.size === 0 && textTimers.size === 0) {
    state = { ...state, saving: false };
    emit();
  }
}

async function createDocument(o: {
  title?: string;
  text?: string;
  root?: Root;
  folderId?: string | null;
}): Promise<string> {
  const root: Root = o.root ?? "workspace";
  if (root === "secret" && !state.secretUnlocked) throw new Error("Secret Workspace is locked.");
  const now = Date.now();
  const id = uid();
  const doc: DocMeta = {
    id,
    title: o.title ?? nextUntitled(),
    root,
    folderId: o.folderId ?? null,
    favorite: false,
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    viewMode: "split",
    editorScroll: 0,
    previewScroll: 0,
    threads: [],
  };
  const text = o.text ?? "";
  textCache.set(id, text);
  if (!state.privateMode) await writeStoredDoc(doc, text);
  state = { ...state, docs: { ...state.docs, [id]: doc } };
  emit();
  return id;
}

function applyMetaPatch(id: string, patch: Partial<Omit<DocMeta, "id">>): void {
  const doc = state.docs[id];
  if (!doc) return;
  const updated: DocMeta = { ...doc, ...patch, id: doc.id };
  state = { ...state, docs: { ...state.docs, [id]: updated } };
  emit();
  void persistDocMeta(updated);
}

async function duplicateDocument(id: string): Promise<string> {
  const doc = state.docs[id];
  if (!doc) throw new Error("Document not found.");
  const text = await loadText(id);
  const now = Date.now();
  const newId = uid();
  const copy: DocMeta = {
    ...doc,
    id: newId,
    title: `${doc.title} copy`,
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    threads: [],
  };
  textCache.set(newId, text);
  if (!state.privateMode) await writeStoredDoc(copy, text);
  state = { ...state, docs: { ...state.docs, [newId]: copy } };
  emit();
  return newId;
}

async function moveDocuments(ids: string[], folderId: string | null, root: Root): Promise<void> {
  if (root === "secret" && !state.secretUnlocked) throw new Error("Secret Workspace is locked.");
  const updates: Record<string, DocMeta> = {};
  for (const id of ids) {
    const doc = state.docs[id];
    if (!doc) continue;
    if (doc.root === root && doc.folderId === folderId) continue;
    const text = await loadText(id);
    const updated: DocMeta = { ...doc, root, folderId, updatedAt: Date.now() };
    if (!state.privateMode) {
      if (doc.root !== root) await removeStoredDoc(id, doc.root);
      await writeStoredDoc(updated, text);
    }
    updates[id] = updated;
  }
  if (Object.keys(updates).length === 0) return;
  state = { ...state, docs: { ...state.docs, ...updates } };
  emit();
}

async function createFolderRecord(name: string, parentId: string | null, root: Root): Promise<string> {
  const id = uid();
  const folder: Folder = { id, name, root, parentId, createdAt: Date.now() };
  if (!state.privateMode) {
    if (root === "secret") {
      await persistSecretFolders({ ...state.folders, [id]: folder });
    } else {
      await (await getDB()).put("folders", folder);
    }
  }
  state = { ...state, folders: { ...state.folders, [id]: folder } };
  emit();
  return id;
}

function renameFolderRecord(id: string, name: string): void {
  const folder = state.folders[id];
  if (!folder) return;
  const updated: Folder = { ...folder, name };
  state = { ...state, folders: { ...state.folders, [id]: updated } };
  emit();
  if (state.privateMode) return;
  if (updated.root === "secret") {
    void persistSecretFolders(state.folders).catch((err) => console.error(err));
  } else {
    void (async () => {
      await (await getDB()).put("folders", updated);
    })().catch((err) => console.error(err));
  }
}

async function deleteDocuments(ids: string[]): Promise<void> {
  const nextDocs = { ...state.docs };
  const db = state.privateMode ? null : await getDB();
  for (const id of ids) {
    const doc = nextDocs[id];
    if (!doc) continue;
    if (db) {
      if (doc.root === "secret") {
        const cipher = await db.get("secretRecords", id);
        if (!cipher) {
          delete nextDocs[id];
          textCache.delete(id);
          continue;
        }
        const record: TrashRecord = { id, kind: "secret-doc", deletedAt: Date.now(), payload: cipher };
        await db.put("trash", record);
        await db.delete("secretRecords", id);
      } else {
        const text = await loadText(id);
        const record: TrashRecord = {
          id,
          kind: "doc",
          deletedAt: Date.now(),
          payload: { ...doc, text },
        };
        await db.put("trash", record);
        await db.delete("documents", id);
        await db.delete("contents", id);
      }
    }
    delete nextDocs[id];
    textCache.delete(id);
  }
  state = { ...state, docs: nextDocs };
  emit();
}

async function deleteFolderRecord(id: string): Promise<void> {
  const folder = state.folders[id];
  if (!folder) return;
  const subtree = collectFolderSubtree(state.folders, id);
  const folders = { ...state.folders };
  for (const folderId of subtree) delete folders[folderId];
  const docs = { ...state.docs };
  const movedIds: string[] = [];
  for (const doc of Object.values(docs)) {
    if (doc.folderId !== null && subtree.has(doc.folderId)) {
      docs[doc.id] = { ...doc, folderId: null };
      movedIds.push(doc.id);
    }
  }
  state = { ...state, folders, docs };
  emit();
  if (state.privateMode) return;
  const db = await getDB();
  if (folder.root === "secret") {
    await persistSecretFolders(folders);
  } else {
    for (const folderId of subtree) await db.delete("folders", folderId);
  }
  for (const docId of movedIds) {
    await persistDocMeta(docs[docId]);
  }
}

function applyPrivateMode(on: boolean): void {
  state = { ...state, privateMode: on };
  emit();
}

async function loadState(): Promise<void> {
  const db = await getDB();
  const storedDocs = await db.getAll("documents");
  const storedFolders = await db.getAll("folders");
  const docs: Record<string, DocMeta> = {};
  for (const doc of storedDocs) docs[doc.id] = { ...doc, threads: doc.threads ?? [] };
  const folders: Record<string, Folder> = {};
  for (const folder of storedFolders) folders[folder.id] = folder;
  const manifest = await getMeta<SecretManifest>("secretManifest");
  textCache.clear();
  state = { ...state, docs, folders, secretExists: manifest !== undefined };
}

async function seedWelcome(): Promise<void> {
  const now = Date.now();
  const id = uid();
  const doc: DocMeta = {
    id,
    title: "Welcome to Markdown",
    root: "workspace",
    folderId: null,
    favorite: false,
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    viewMode: "split",
    editorScroll: 0,
    previewScroll: 0,
    threads: [],
  };
  textCache.set(id, welcomeMarkdown);
  if (!state.privateMode) {
    const db = await getDB();
    await db.put("documents", doc);
    await db.put("contents", { id, text: welcomeMarkdown });
  }
  state = { ...state, docs: { ...state.docs, [id]: doc } };
}

async function initWorkspace(): Promise<void> {
  try {
    const db = await getDB();
    const vaultId = await getMeta<string>("vaultId");
    if (typeof vaultId !== "string") await putMeta("vaultId", uid());
    const trash = await db.getAll("trash");
    const cutoff = Date.now() - LIMITS.trashDays * 86_400_000;
    for (const record of trash) {
      if (isValidTrash(record) && record.deletedAt < cutoff) await db.delete("trash", record.id);
    }
    await loadState();
    if (Object.keys(state.docs).length === 0 && !firstRunSeen()) {
      await seedWelcome();
    }
    state = { ...state, ready: true };
    emit();
  } catch (err) {
    if (err instanceof StorageUnavailableError) throw err;
    throw new StorageUnavailableError(err instanceof Error ? err.message : undefined);
  }
}

async function loadSecretState(key: CryptoKey): Promise<void> {
  const db = await getDB();
  const records = await db.getAll("secretRecords");
  const docs = { ...state.docs };
  const folders = { ...state.folders };
  for (const doc of Object.values(docs)) if (doc.root === "secret") delete docs[doc.id];
  for (const folder of Object.values(folders)) if (folder.root === "secret") delete folders[folder.id];
  for (const record of records) {
    if (record.id === SECRET_FOLDERS_ID) {
      const payload = await decryptSecretRecord<SecretFoldersPayload>(key, record);
      for (const folder of payload.folders ?? []) folders[folder.id] = folder;
      continue;
    }
    try {
      const payload = await decryptSecretRecord<SecretDocPayload>(key, record);
      docs[payload.meta.id] = { ...payload.meta, threads: payload.meta.threads ?? [] };
      textCache.set(payload.meta.id, payload.text);
    } catch {
      // Corrupt or foreign record: leave it encrypted and untouched.
    }
  }
  state = { ...state, docs, folders };
}

async function unlockSecretWithPassword(password: string): Promise<boolean> {
  const manifest = await getMeta<SecretManifest>("secretManifest");
  if (!manifest) return false;
  const key = await verifySecretManifest(password, manifest);
  if (!key) return false;
  setSessionKey(key);
  await loadSecretState(key);
  state = { ...state, secretUnlocked: true, secretExists: true };
  emit();
  return true;
}

async function createSecretWithPassword(password: string): Promise<void> {
  const { key, manifest } = await createSecretManifest(password);
  await putMeta("secretManifest", manifest);
  setSessionKey(key);
  const db = await getDB();
  await db.put(
    "secretRecords",
    await encryptSecretRecord<SecretFoldersPayload>(key, SECRET_FOLDERS_ID, { folders: [] })
  );
  state = { ...state, secretUnlocked: true, secretExists: true };
  emit();
}

function lockSecretWorkspace(): void {
  const docs = { ...state.docs };
  const folders = { ...state.folders };
  for (const doc of Object.values(docs)) {
    if (doc.root === "secret") {
      delete docs[doc.id];
      textCache.delete(doc.id);
    }
  }
  for (const folder of Object.values(folders)) {
    if (folder.root === "secret") delete folders[folder.id];
  }
  setSessionKey(null);
  state = { ...state, docs, folders, secretUnlocked: false };
  emit();
}

async function resetSecretWorkspace(): Promise<void> {
  const db = await getDB();
  await db.clear("secretRecords");
  await deleteMeta("secretManifest");
  lockSecretWorkspace();
  state = { ...state, secretExists: false };
  emit();
}

async function resetWorkspace(): Promise<void> {
  const db = await getDB();
  await db.clear("documents");
  await db.clear("contents");
  await db.clear("folders");
  await db.clear("secretRecords");
  await db.clear("trash");
  await deleteMeta("secretManifest");
  await putMeta("vaultId", uid());
  setSessionKey(null);
  textCache.clear();
  for (const timer of textTimers.values()) window.clearTimeout(timer);
  textTimers.clear();
  pendingText.clear();
  untitled = 0;
  if (typeof localStorage !== "undefined") {
    localStorage.removeItem(LS.openTabs);
    localStorage.removeItem(LS.activeTab);
    localStorage.removeItem(LS.untitledCounter);
    localStorage.removeItem(LS.seenReleaseNotes);
  }
  state = { ...state, docs: {}, folders: {}, secretUnlocked: false, secretExists: false, saving: false };
  await seedWelcome();
  emit();
}

async function readTrash(): Promise<TrashRecord[]> {
  const records = await (await getDB()).getAll("trash");
  return records.slice().sort((a, b) => b.deletedAt - a.deletedAt);
}

async function restoreTrashRecords(ids: string[]): Promise<void> {
  const db = await getDB();
  const docs = { ...state.docs };
  for (const id of ids) {
    const record = await db.get("trash", id);
    if (!record) continue;
    if (record.kind === "doc") {
      const payload = record.payload as DocRecord;
      const { text, ...meta } = payload;
      const doc: DocMeta = { ...meta, threads: meta.threads ?? [] };
      await db.put("documents", doc);
      await db.put("contents", { id: doc.id, text });
      textCache.set(doc.id, text);
      docs[doc.id] = doc;
    } else {
      const cipher = record.payload as SecretCipher;
      await db.put("secretRecords", cipher);
      const key = getSessionKey();
      if (key && state.secretUnlocked) {
        const payload = await decryptSecretRecord<SecretDocPayload>(key, cipher);
        docs[cipher.id] = { ...payload.meta, threads: payload.meta.threads ?? [] };
        textCache.set(cipher.id, payload.text);
      }
    }
    await db.delete("trash", id);
  }
  state = { ...state, docs };
  emit();
}

async function purgeTrashRecords(ids: string[] | "all"): Promise<void> {
  const db = await getDB();
  if (ids === "all") {
    await db.clear("trash");
    return;
  }
  for (const id of ids) await db.delete("trash", id);
}

async function exportBackupBlob(opts: BackupOptions): Promise<Blob> {
  const snapshot = state;
  const vaultId = (await getMeta<string>("vaultId")) ?? uid();
  const used = new Set<string>();
  const files: { path: string; text: string }[] = [];
  const docs: BackupDocEntry[] = [];
  for (const doc of Object.values(snapshot.docs)) {
    if (doc.root !== "workspace") continue;
    const text = await loadText(doc.id);
    const path = uniquePath(docMarkdownPath(doc, snapshot.folders), used);
    const { threads, ...meta } = doc;
    docs.push({ id: doc.id, path, meta, threads });
    files.push({ path, text });
  }
  const folders = Object.values(snapshot.folders).filter((folder) => folder.root === "workspace");
  const manifest: BackupManifest = { version: 1, vaultId, folders, docs };
  if (opts.includeSecret) {
    const secretManifest = await getMeta<SecretManifest>("secretManifest");
    if (secretManifest) {
      const records = await (await getDB()).getAll("secretRecords");
      manifest.secret = {
        manifest: serializeSecretManifest(secretManifest),
        records: records.map(serializeSecretCipher),
      };
    }
  }
  return buildBackupZip(manifest, files);
}

async function importBackupFile(file: File): Promise<void> {
  const buffer = await file.arrayBuffer();
  const { manifest, files } = parseBackupZip(buffer);
  const db = await getDB();
  await db.clear("documents");
  await db.clear("contents");
  await db.clear("folders");
  await db.clear("secretRecords");
  textCache.clear();
  const docs: Record<string, DocMeta> = {};
  for (const entry of manifest.docs) {
    const text = files.get(entry.path) ?? "";
    const doc: DocMeta = { ...entry.meta, id: entry.id, threads: entry.threads ?? [] };
    await db.put("documents", doc);
    await db.put("contents", { id: entry.id, text });
    textCache.set(entry.id, text);
    docs[entry.id] = doc;
  }
  const folders: Record<string, Folder> = {};
  for (const folder of manifest.folders) {
    await db.put("folders", folder);
    folders[folder.id] = folder;
  }
  await putMeta("vaultId", manifest.vaultId);
  if (manifest.secret) {
    await putMeta("secretManifest", deserializeSecretManifest(manifest.secret.manifest));
    for (const record of manifest.secret.records) {
      await db.put("secretRecords", deserializeSecretCipher(record));
    }
  } else {
    await deleteMeta("secretManifest");
  }
  setSessionKey(null);
  state = {
    ...state,
    docs,
    folders,
    secretUnlocked: false,
    secretExists: Boolean(manifest.secret),
    ready: true,
  };
  emit();
}

async function readStorageUsage(): Promise<{
  usage: number;
  quota: number;
  normalDocs: number;
  secretDocs: number;
}> {
  let usage = 0;
  let quota = 0;
  if (typeof navigator !== "undefined" && navigator.storage && navigator.storage.estimate) {
    const estimate = await navigator.storage.estimate();
    usage = estimate.usage ?? 0;
    quota = estimate.quota ?? 0;
  }
  let normalDocs = 0;
  let secretDocs = 0;
  for (const doc of Object.values(state.docs)) {
    if (doc.root === "secret") secretDocs += 1;
    else normalDocs += 1;
  }
  return { usage, quota, normalDocs, secretDocs };
}

/** ZIP of every document inside `folderId`'s subtree (paths mirror the workspace tree). */
export async function buildFolderZip(folderId: string): Promise<Blob> {
  const snapshot = state;
  const subtree = collectFolderSubtree(snapshot.folders, folderId);
  const ids = Object.values(snapshot.docs)
    .filter((doc) => doc.folderId !== null && subtree.has(doc.folderId))
    .map((doc) => doc.id);
  return buildDocsZip(ids);
}

/** ZIP of the given documents (paths mirror the workspace tree). */
export async function buildDocsZip(ids: string[]): Promise<Blob> {
  const snapshot = state;
  const used = new Set<string>();
  const files: { path: string; text: string }[] = [];
  for (const id of ids) {
    const doc = snapshot.docs[id];
    if (!doc) continue;
    const text = await loadText(id);
    files.push({ path: uniquePath(docMarkdownPath(doc, snapshot.folders), used), text });
  }
  return zipTextFiles(files);
}

export const workspace = {
  subscribe(cb: () => void): () => void {
    listeners.add(cb);
    return () => {
      listeners.delete(cb);
    };
  },
  getSnapshot(): WorkspaceState {
    return state;
  },
  init(): Promise<void> {
    return initWorkspace();
  },
  getText(id: string): Promise<string> {
    return loadText(id);
  },
  setText(id: string, text: string): void {
    scheduleTextSave(id, text);
  },
  createDoc(o: { title?: string; text?: string; root?: Root; folderId?: string | null }): Promise<string> {
    return createDocument(o);
  },
  updateMeta(id: string, patch: Partial<Omit<DocMeta, "id">>): void {
    applyMetaPatch(id, patch);
  },
  duplicate(id: string): Promise<string> {
    return duplicateDocument(id);
  },
  moveDocs(ids: string[], folderId: string | null, root: Root): Promise<void> {
    return moveDocuments(ids, folderId, root);
  },
  createFolder(name: string, parentId: string | null, root: Root): Promise<string> {
    return createFolderRecord(name, parentId, root);
  },
  renameFolder(id: string, name: string): void {
    renameFolderRecord(id, name);
  },
  deleteDocs(ids: string[]): Promise<void> {
    return deleteDocuments(ids);
  },
  deleteFolder(id: string): Promise<void> {
    return deleteFolderRecord(id);
  },
  setPrivateMode(on: boolean): void {
    applyPrivateMode(on);
  },
  unlockSecret(password: string): Promise<boolean> {
    return unlockSecretWithPassword(password);
  },
  createSecret(password: string): Promise<void> {
    return createSecretWithPassword(password);
  },
  lockSecret(): void {
    lockSecretWorkspace();
  },
  resetSecret(): Promise<void> {
    return resetSecretWorkspace();
  },
  resetAll(): Promise<void> {
    return resetWorkspace();
  },
  listTrash(): Promise<TrashRecord[]> {
    return readTrash();
  },
  restoreTrash(ids: string[]): Promise<void> {
    return restoreTrashRecords(ids);
  },
  purgeTrash(ids: string[] | "all"): Promise<void> {
    return purgeTrashRecords(ids);
  },
  exportBackup(opts: BackupOptions): Promise<Blob> {
    return exportBackupBlob(opts);
  },
  importBackup(file: File): Promise<void> {
    return importBackupFile(file);
  },
  storageUsage(): Promise<{ usage: number; quota: number; normalDocs: number; secretDocs: number }> {
    return readStorageUsage();
  },
};

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

export function naturalCompare(a: string, b: string): number {
  return collator.compare(a, b);
}