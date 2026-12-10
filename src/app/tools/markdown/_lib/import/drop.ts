import { markdownFileProblem, readMarkdownText } from "./local";

export interface DropResult {
  /** Folder paths (segment arrays, including empty folders). */
  folders: string[][];
  /** File paths (segment arrays, last segment is the file name) with their File. */
  files: { path: string[]; file: File }[];
}

interface CollectedFile {
  path: string[];
  file: File | null;
  entry: FileSystemFileEntry | null;
}

function fileFromEntry(entry: FileSystemFileEntry): Promise<File> {
  const { promise, resolve, reject } = Promise.withResolvers<File>();
  entry.file(resolve, reject);
  return promise;
}

function readEntryBatch(
  reader: FileSystemDirectoryReader,
): Promise<FileSystemEntry[]> {
  const { promise, resolve, reject } =
    Promise.withResolvers<FileSystemEntry[]>();
  reader.readEntries(resolve, reject);
  return promise;
}

/**
 * Walk `DataTransferItem.webkitGetAsEntry()` trees recursively, preserving
 * nested and empty folders. File reads from dropped directory entries are
 * bounded to 4 in flight.
 */
export async function collectDroppedFiles(
  items: DataTransferItemList,
  onProgress?: (done: number, total: number) => void,
): Promise<DropResult> {
  const folders: string[][] = [];
  const pending: CollectedFile[] = [];

  for (const item of items) {
    const entry = item.webkitGetAsEntry?.();
    if (entry) {
      if (entry.isDirectory) {
        await walkDirectory(entry as FileSystemDirectoryEntry, [], folders, pending);
      } else if (entry.isFile) {
        pending.push({
          path: [entry.name],
          file: null,
          entry: entry as FileSystemFileEntry,
        });
      }
      // Unrecognised entry kinds are skipped.
    } else {
      const plain = item.getAsFile();
      if (plain) pending.push({ path: [plain.name], file: plain, entry: null });
    }
  }

  const total = pending.length;
  let done = 0;
  let next = 0;
  const workers: Promise<void>[] = [];
  for (let i = 0; i < Math.min(4, total); i += 1) {
    workers.push(
      (async () => {
        for (;;) {
          const index = next;
          next += 1;
          if (index >= total) return;
          const collected = pending[index];
          if (collected.entry) {
            try {
              collected.file = await fileFromEntry(collected.entry);
            } catch {
              collected.file = null; // underlying file vanished; dropped below
            }
          }
          done += 1;
          onProgress?.(done, total);
        }
      })(),
    );
  }
  await Promise.all(workers);

  const files: { path: string[]; file: File }[] = [];
  for (const collected of pending) {
    if (collected.file) files.push({ path: collected.path, file: collected.file });
  }
  return { folders, files };
}

/**
 * Filter a `DropResult` down to importable Markdown files. Bad files are
 * skipped silently; their paths come back in `skipped` so callers can toast
 * a count instead of per-file errors.
 */
export async function dropResultToMarkdownFiles(
  result: DropResult,
): Promise<{ files: { path: string; text: string }[]; skipped: string[] }> {
  const files: { path: string; text: string }[] = [];
  const skipped: string[] = [];
  for (const entry of result.files) {
    const path = entry.path.join("/");
    const problem = await markdownFileProblem(entry.file);
    if (problem) {
      skipped.push(path);
      continue;
    }
    files.push({ path, text: await readMarkdownText(entry.file) });
  }
  return { files, skipped };
}

async function walkDirectory(
  dir: FileSystemDirectoryEntry,
  prefix: string[],
  folders: string[][],
  files: CollectedFile[],
): Promise<void> {
  const here = [...prefix, dir.name];
  folders.push(here);
  const reader = dir.createReader();
  // readEntries() returns in batches (Safari caps at 100); keep reading
  // until it comes back empty.
  for (;;) {
    const batch = await readEntryBatch(reader);
    if (batch.length === 0) break;
    for (const child of batch) {
      if (child.isDirectory) {
        await walkDirectory(child as FileSystemDirectoryEntry, here, folders, files);
      } else if (child.isFile) {
        files.push({
          path: [...here, child.name],
          file: null,
          entry: child as FileSystemFileEntry,
        });
      }
    }
  }
}
