import type { VisualSettings } from "../types";
import { LIMITS } from "../constants";

export interface HeadingInfo {
  level: 1 | 2 | 3 | 4 | 5 | 6;
  text: string;
  id: string;
  line: number; // 1-based source line
}

export interface TocOptions {
  minLevel: number;
  maxLevel: number;
  style: "bullet" | "numbered" | "plain";
  normalize: boolean;
  collapsible: boolean;
}

export const DEFAULT_TOC_OPTIONS: TocOptions = {
  minLevel: 2,
  maxLevel: 4,
  style: "bullet",
  normalize: false,
  collapsible: false,
};

export interface RenderBlock {
  hash: string;
  html: string;
}

export interface RenderRequest {
  text: string;
  visual: VisualSettings;
}

export interface RenderResponse {
  blocks: RenderBlock[];
  headings: { level: 1 | 2 | 3 | 4 | 5 | 6; text: string; line: number }[];
  hasMath: boolean;
}

let workerFailures = 0;
let sharedWorker: Worker | null = null;
let workerSeq = 0;

interface PendingRender {
  resolve: (value: RenderResponse) => void;
  reject: (error: Error) => void;
  timer: number;
}

const pending = new Map<number, PendingRender>();

function fnv1a32(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

const blockCache = new Map<string, string>();
const BLOCK_CACHE_LIMIT = 5000;

function getWorker(): Worker {
  if (!sharedWorker) {
    sharedWorker = new Worker(new URL("./render.worker.ts", import.meta.url), {
      type: "module",
    });
    sharedWorker.onmessage = (event: MessageEvent) => {
      const data = event.data as
        | { seq: number; ok: true; response: RenderResponse }
        | { seq: number; ok: false; message: string };
      const entry = pending.get(data.seq);
      if (!entry) return;
      pending.delete(data.seq);
      window.clearTimeout(entry.timer);
      if (data.ok) entry.resolve(data.response);
      else entry.reject(new Error(data.message));
    };
    sharedWorker.onerror = () => {
      for (const [, entry] of pending) {
        window.clearTimeout(entry.timer);
        entry.reject(new Error("render worker failed"));
      }
      pending.clear();
    };
  }
  return sharedWorker;
}

function renderInWorker(
  text: string,
  visual: VisualSettings
): Promise<RenderResponse> {
  const worker = getWorker();
  const seq = (workerSeq += 1);
  return new Promise<RenderResponse>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      pending.delete(seq);
      reject(new Error("render worker timed out"));
    }, LIMITS.workerRenderTimeoutMs);
    pending.set(seq, { resolve, reject, timer });
    const request: RenderRequest & { seq: number } = { seq, text, visual };
    worker.postMessage(request);
  });
}

function tagBlockHashes(html: string, blocks: RenderBlock[]): string {
  if (typeof document === "undefined") return html;
  const host = document.createElement("div");
  host.innerHTML = html;
  const children = Array.from(host.children);
  const count = Math.min(children.length, blocks.length);
  for (let i = 0; i < count; i += 1) {
    children[i].setAttribute("data-block-hash", blocks[i].hash);
  }
  return host.innerHTML;
}

/**
 * Render Markdown to sanitized HTML plus heading metadata.
 * Small docs parse on the main thread; large docs (>50k chars) go to a
 * Turbopack-supported worker, which runs marked only — DOMPurify
 * sanitization always runs on the main thread.
 */
export async function renderMarkdown(
  text: string,
  v: VisualSettings
): Promise<{ html: string; headings: HeadingInfo[]; hasMath: boolean }> {
  const [{ splitFrontMatter, sanitizeHtml, collectHeadings }, { createSlugger }] =
    await Promise.all([import("./toc"), import("./extensions")]);
  const { parseMarkdownRaw } = await import("./markdown");

  const NEEDS_GLOBAL = /(^|\n)\[\^[^\]]+\]:|\n\[[^\]]+\]:[ \t]*\S|\n:[ \t]+\S|\[\^/m;
  const canUseWorker =
    typeof Worker !== "undefined" &&
    text.length > LIMITS.workerRenderThreshold &&
    !NEEDS_GLOBAL.test(text) &&
    workerFailures < 2;

  if (canUseWorker) {
    try {
      const response = await renderInWorker(text, v);
      const { sanitizeHtml: sanitize } = await import("./toc");
      const sanitizedBlocks = response.blocks.map((block) => {
        const cached = blockCache.get(block.hash);
        if (cached !== undefined) return { hash: block.hash, html: cached };
        const clean = sanitize(block.html);
        if (blockCache.size >= BLOCK_CACHE_LIMIT) {
          const oldest = blockCache.keys().next().value;
          if (oldest !== undefined) blockCache.delete(oldest);
        }
        blockCache.set(block.hash, clean);
        return { hash: block.hash, html: clean };
      });
      const { body, tableHtml } = splitFrontMatter(text);
      void body;
      const slugger = createSlugger();
      const headings: HeadingInfo[] = response.headings.map((h) => ({
        level: h.level,
        text: h.text,
        id: slugger(h.text),
        line: h.line,
      }));
      const joined = sanitizedBlocks.map((b) => b.html).join("");
      return { html: (tableHtml ?? "") + joined, headings, hasMath: response.hasMath };
    } catch {
      workerFailures += 1;
      if (workerFailures >= 2 && sharedWorker) {
        sharedWorker.terminate();
        sharedWorker = null;
      }
    }
  }

  const { body, tableHtml } = splitFrontMatter(text);
  const { html, headings, hasMath } = await parseMarkdownRaw(body, v);
  const slugger = createSlugger();
  const withIds: HeadingInfo[] = headings.map((h) => ({
    level: h.level,
    text: h.text,
    id: slugger(h.text),
    line: h.line,
  }));
  const clean = sanitizeHtml(html);
  void collectHeadings;
  void fnv1a32;
  void tagBlockHashes;
  return { html: (tableHtml ?? "") + clean, headings: withIds, hasMath };
}

export { fnv1a32 };

export function computeStats(text: string): {
  words: number;
  chars: number;
  minutes: number;
} {
  const chars = text.length;
  const words = text.trim() === "" ? 0 : text.trim().split(/\s+/).filter(Boolean).length;
  const minutes = words === 0 ? 0 : Math.max(1, Math.ceil(words / 200));
  return { words, chars, minutes };
}
