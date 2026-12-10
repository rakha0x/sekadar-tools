import { marked, type Tokens } from "marked";
import type { ReviewAnchor } from "../types";

/**
 * A selection/anchor captured from the live preview. Shape matches
 * `ReviewAnchor` minus the `kind` field, which the caller infers from the
 * source (text selection vs. media element) via `toReviewAnchor`.
 */
export interface AnchoredSelection {
  /** Index of the enclosing top-level block among the preview's block children. */
  blockIndex: number;
  /** fnv1a32 hex of the block's raw markdown source; used to detect drift. */
  blockHash: string;
  /** Selected text, or a media descriptor (e.g. `mermaid`, `img:<src>`, `math:<tex>`). */
  quote: string;
  /** Char offset of the selection start inside the block's textContent (text anchors only). */
  start?: number;
  /** Char offset of the selection end inside the block's textContent (text anchors only). */
  end?: number;
}

/** FNV-1a 32-bit, 8-char hex. Mirrors the hash the render pipeline uses. */
export function fnv1a32(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

// Same leading-block match the renderer uses (see _lib/render/toc.ts).
const FRONT_MATTER_RE = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/;

/**
 * Top-level block tokens: `marked.lexer` on the front-matter-stripped body,
 * with blank-line (`space`) and reference-definition (`def`) tokens removed.
 * These line up 1:1 (in order) with the preview's rendered markdown blocks.
 */
function blockTokens(text: string): Tokens.Generic[] {
  let body = text;
  const match = FRONT_MATTER_RE.exec(text);
  if (match) body = text.slice(match[0].length);
  return marked.lexer(body).filter((t) => t.type !== "space" && t.type !== "def");
}

/** fnv1a32 of the block's raw source; falls back to a stable hash if out of range. */
function blockHashFor(text: string, blockIndex: number): string {
  const token = blockTokens(text)[blockIndex];
  return fnv1a32(token ? token.raw : "");
}

const FRONTMATTER_CLASS = "md-frontmatter";
const MEDIA_SELECTOR = "img, .md-diagram, .katex";

/** The preview's top-level markdown blocks: element children minus the front-matter table. */
export function previewBlockElements(root: HTMLElement): HTMLElement[] {
  return Array.from(root.children).filter(
    (child): child is HTMLElement =>
      child instanceof HTMLElement && !child.classList.contains(FRONTMATTER_CLASS)
  );
}

/** Walk up from `node` to the top-level block child of `root` (or null). */
function topLevelBlock(root: HTMLElement, node: Node | null): HTMLElement | null {
  let element: Node | null = node;
  if (element && element.nodeType === Node.TEXT_NODE) element = element.parentElement;
  while (element && element.parentElement && element.parentElement !== root) {
    element = element.parentElement;
  }
  if (element && element.nodeType === Node.ELEMENT_NODE && element.parentElement === root) {
    return element as HTMLElement;
  }
  return null;
}

/** Char offset of `(container, offset)` within `block`'s textContent. */
function textOffsetIn(block: HTMLElement, container: Node, offset: number): number {
  const range = document.createRange();
  range.selectNodeContents(block);
  try {
    range.setEnd(container, offset);
  } catch {
    return 0;
  }
  return range.toString().length;
}

/**
 * Capture an anchor from the current `window.getSelection()` inside the
 * preview. A real text selection yields a text anchor (quote = selected text,
 * start/end = offsets in the block's textContent); a caret resting on a media
 * element (image / diagram / KaTeX) yields a media anchor (quote = descriptor).
 * Returns null when nothing inside the preview is selected.
 */
export function anchorFromSelection(
  root: HTMLElement,
  text: string
): AnchoredSelection | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  const startNode =
    range.startContainer.nodeType === Node.TEXT_NODE
      ? range.startContainer.parentElement
      : range.startContainer;
  if (!startNode || !root.contains(startNode)) return null;

  const caretNode =
    range.commonAncestorContainer.nodeType === Node.TEXT_NODE
      ? range.commonAncestorContainer.parentElement
      : range.commonAncestorContainer;
  const mediaElement =
    caretNode instanceof Element ? caretNode.closest(MEDIA_SELECTOR) : null;
  const hasText = selection.toString().trim().length > 0;

  // A genuine text selection always wins, even if it overlaps a media block.
  if (hasText) return buildTextAnchor(root, text, range);
  // Otherwise a caret sitting on a media element is a media anchor.
  if (mediaElement) return buildMediaAnchor(root, text, mediaElement as HTMLElement);
  return buildTextAnchor(root, text, range);
}

function buildTextAnchor(
  root: HTMLElement,
  text: string,
  range: Range
): AnchoredSelection | null {
  const block =
    topLevelBlock(root, range.commonAncestorContainer) ??
    topLevelBlock(root, range.startContainer);
  if (!block) return null;
  const blockIndex = previewBlockElements(root).indexOf(block);
  if (blockIndex < 0) return null;

  const blockText = block.textContent ?? "";
  const start = block.contains(range.startContainer)
    ? textOffsetIn(block, range.startContainer, range.startOffset)
    : 0;
  const end = block.contains(range.endContainer)
    ? textOffsetIn(block, range.endContainer, range.endOffset)
    : blockText.length;
  const clampedStart = Math.max(0, Math.min(start, blockText.length));
  const clampedEnd = Math.max(clampedStart, Math.min(end, blockText.length));

  return {
    blockIndex,
    blockHash: blockHashFor(text, blockIndex),
    quote: range.toString(),
    start: clampedStart,
    end: clampedEnd,
  };
}

function buildMediaAnchor(
  root: HTMLElement,
  text: string,
  mediaElement: HTMLElement
): AnchoredSelection | null {
  const block = topLevelBlock(root, mediaElement);
  if (!block) return null;
  const blockIndex = previewBlockElements(root).indexOf(block);
  if (blockIndex < 0) return null;
  return {
    blockIndex,
    blockHash: blockHashFor(text, blockIndex),
    quote: mediaDescriptor(mediaElement, text, blockIndex),
  };
}

/** A short descriptor for a media element, e.g. `mermaid`, `img:<src>`, `math:<tex>`. */
function mediaDescriptor(
  mediaElement: HTMLElement,
  text: string,
  blockIndex: number
): string {
  if (mediaElement.tagName === "IMG") {
    const img = mediaElement as HTMLImageElement;
    const src = img.getAttribute("src") ?? "";
    return `img:${src}`;
  }
  const diagram = mediaElement.closest(".md-diagram") as HTMLElement | null;
  if (diagram) {
    return diagram.dataset.mdFence || "diagram";
  }
  if (mediaElement.closest(".katex")) {
    const raw = blockTokens(text)[blockIndex]?.raw ?? "";
    const match = raw.match(/^\$\$([\s\S]*?)\$\$/);
    const tex = match ? match[1].trim() : "";
    return tex ? `math:${tex}` : "math";
  }
  return "media";
}

/**
 * Re-verify a stored anchor against the current source. An anchor is valid only
 * when the block at `anchor.blockIndex` still hashes to `anchor.blockHash`;
 * anything else (edits, insertions shifting the block) ⇒ `unanchored`.
 */
export function resolveAnchor(
  root: HTMLElement,
  text: string,
  anchor: Pick<ReviewAnchor, "blockIndex" | "blockHash">
): { status: "anchored" | "unanchored" } {
  if (!root) return { status: "unanchored" };
  const token = blockTokens(text)[anchor.blockIndex];
  if (!token) return { status: "unanchored" };
  const status = fnv1a32(token.raw) === anchor.blockHash ? "anchored" : "unanchored";
  return { status };
}

/** Human-readable anchor label: the quote, truncated to 80 chars. */
export function describeAnchor(anchor: { quote: string }): string {
  const quote = anchor.quote ?? "";
  return quote.length > 80 ? `${quote.slice(0, 79)}…` : quote;
}

/** Convert a captured selection into a `ReviewAnchor` with the given kind. */
export function toReviewAnchor(
  selection: AnchoredSelection,
  kind: "text" | "media"
): ReviewAnchor {
  const anchor: ReviewAnchor = {
    kind,
    blockIndex: selection.blockIndex,
    blockHash: selection.blockHash,
    quote: selection.quote,
  };
  if (kind === "text") {
    if (selection.start !== undefined) anchor.start = selection.start;
    if (selection.end !== undefined) anchor.end = selection.end;
  }
  return anchor;
}

/** Guess the `ReviewAnchor` kind from a captured selection: text anchors carry start/end. */
export function inferKind(selection: AnchoredSelection): "text" | "media" {
  return selection.start !== undefined ? "text" : "media";
}
