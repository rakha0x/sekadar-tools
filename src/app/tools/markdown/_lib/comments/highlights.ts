import type { ReviewThread } from "../types";
import { previewBlockElements } from "./anchor";

const MEDIA_OUTLINE = "2px solid #3b82f6";
const MEDIA_ACTIVE_OUTLINE = "2px solid #1d4ed8";

// TS 5.9's DOM lib types `CSS.highlights` as a `HighlightRegistry` that only
// declares `forEach`; the real API also has `set`/`delete`. Cast to reach them.
interface HighlightRegistryLike {
  set(key: string, highlight: Highlight): void;
  delete(key: string): void;
}

function registry(): HighlightRegistryLike | null {
  if (typeof CSS === "undefined" || !("highlights" in CSS)) return null;
  return CSS.highlights as unknown as HighlightRegistryLike;
}

/** Build a `Range` covering `[start, end)` of `element`'s textContent. */
function rangeForOffsets(element: Element, start: number, end: number): Range | null {
  if (end <= start) return null;
  const total = element.textContent?.length ?? 0;
  if (start < 0 || end > total || start >= total) return null;

  const textNodes: Text[] = [];
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) textNodes.push(node as Text);
  }
  if (textNodes.length === 0) return null;

  // Character offset `p` maps to the first text node whose span contains it
  // (span [idx, idx+len)); a boundary p == idx+len rolls into the next node.
  const locate = (p: number): { node: Text; offset: number } | null => {
    let idx = 0;
    for (const node of textNodes) {
      const len = node.data.length;
      if (p < idx + len) return { node, offset: p - idx };
      idx += len;
    }
    const last = textNodes[textNodes.length - 1];
    return last ? { node: last, offset: last.data.length } : null;
  };

  const s = locate(start);
  const e = locate(end);
  if (!s || !e) return null;
  if (s.node === e.node && s.offset >= e.offset) return null;
  const range = document.createRange();
  range.setStart(s.node, s.offset);
  range.setEnd(e.node, e.offset);
  return range;
}

/**
 * Paint comment highlights over the live preview. Text threads are drawn via
 * the CSS Custom Highlight API (`md-comment` / `md-comment-active`); media
 * threads get a `data-md-comment` attribute plus an inline outline on their
 * block. Returns a cleanup that removes everything it added.
 */
export function paintCommentHighlights(
  root: HTMLElement,
  threads: ReviewThread[],
  activeId: string | null
): () => void {
  const reg = registry();
  const commentRanges: Range[] = [];
  let activeRange: Range | null = null;
  const mediaTouched: { element: HTMLElement; threadId: string }[] = [];
  const paintedNames: string[] = [];

  const blocks = previewBlockElements(root);

  for (const thread of threads) {
    const anchor = thread.anchor;
    const block = anchor.blockIndex >= 0 ? (blocks[anchor.blockIndex] ?? null) : null;
    if (!block) continue;

    if (anchor.kind === "media") {
      block.setAttribute("data-md-comment", thread.id);
      block.style.outline = thread.id === activeId ? MEDIA_ACTIVE_OUTLINE : MEDIA_OUTLINE;
      block.style.outlineOffset = "2px";
      mediaTouched.push({ element: block, threadId: thread.id });
    } else {
      if (typeof anchor.start === "number" && typeof anchor.end === "number") {
        const range = rangeForOffsets(block, anchor.start, anchor.end);
        if (range) {
          commentRanges.push(range);
          if (thread.id === activeId) activeRange = range;
        }
      }
    }
  }

  if (reg) {
    if (commentRanges.length > 0) {
      reg.set("md-comment", new Highlight(...commentRanges));
      paintedNames.push("md-comment");
    }
    if (activeRange) {
      reg.set("md-comment-active", new Highlight(activeRange));
      paintedNames.push("md-comment-active");
    }
  }

  return function cleanup(): void {
    for (const { element, threadId } of mediaTouched) {
      if (element.getAttribute("data-md-comment") === threadId) {
        element.removeAttribute("data-md-comment");
        element.style.outline = "";
        element.style.outlineOffset = "";
      }
    }
    for (const name of paintedNames) {
      reg?.delete(name);
    }
  };
}
