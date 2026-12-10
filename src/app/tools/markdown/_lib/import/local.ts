import { LIMITS } from "../constants";

export class ImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportError";
  }
}

const MARKDOWN_EXTENSIONS = /\.(md|markdown)$/i;
const MARKDOWN_MIME = /^text\/markdown$/i;

/** True when the file name or MIME type says this is a Markdown document. */
export function isMarkdownFile(file: File): boolean {
  return MARKDOWN_EXTENSIONS.test(file.name) || MARKDOWN_MIME.test(file.type.toLowerCase());
}

/**
 * Quick, synchronous reason a file cannot be imported (name or size), or
 * `null` when it passes the cheap checks.
 */
export function markdownImportReason(file: File): string | null {
  if (!isMarkdownFile(file)) {
    return "expected .md, .markdown, or text/markdown";
  }
  if (file.size > LIMITS.importFileBytes) {
    return "larger than 10 MB";
  }
  return null;
}

/**
 * Full per-file check: name, size, and a binary sniff of the first
 * `LIMITS.binarySniffBytes` bytes (any 0x00 rejects the file).
 */
export async function markdownFileProblem(file: File): Promise<string | null> {
  const reason = markdownImportReason(file);
  if (reason) return reason;
  const sniff = new Uint8Array(await file.slice(0, LIMITS.binarySniffBytes).arrayBuffer());
  for (let i = 0; i < sniff.length; i += 1) {
    if (sniff[i] === 0) return "binary content detected";
  }
  return null;
}

/** Read a file known to pass `markdownFileProblem` as UTF-8 text. */
export async function readMarkdownText(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return new TextDecoder("utf-8").decode(bytes);
}

/**
 * Read flat (non-folder) Markdown files. Throws `ImportError` on the FIRST
 * rejected file; callers surface `error.message` in a toast.
 */
export async function normalizeToMarkdownFiles(
  files: File[],
): Promise<{ path: string; text: string }[]> {
  const results: { path: string; text: string }[] = [];
  for (const file of files) {
    const problem = await markdownFileProblem(file);
    if (problem) {
      throw new ImportError(`File not supported: ${file.name} (${problem})`);
    }
    results.push({ path: file.name, text: await readMarkdownText(file) });
  }
  return results;
}
