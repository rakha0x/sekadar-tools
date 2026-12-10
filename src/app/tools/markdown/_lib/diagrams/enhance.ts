import type { VisualSettings } from "../types";
import { createDiagramShell } from "../../_components/diagram-shell";
import { DIAGRAM_FENCES, renderDiagram, type RenderContext } from "./renderers";
import { hashString, injectDiagramStyles, sanitizeSvg } from "./util";

export interface EnhanceOptions {
  theme: "light" | "dark";
  signal?: AbortSignal;
}

const FENCE_RE = /language-([\w-]+)/;
const CACHE_LIMIT = 200;
const renderCache = new Map<string, string>();

function visualKey(visual: VisualSettings): string {
  return visual.mermaidTheme + "|" + visual.mermaidStyle;
}

function cacheKey(fence: string, source: string, visual: VisualSettings, theme: string): string {
  return fence + "\u0000" + hashString(source) + "\u0000" + visualKey(visual) + "\u0000" + theme;
}

function trimCache(): void {
  while (renderCache.size > CACHE_LIMIT) {
    const oldest = renderCache.keys().next().value;
    if (oldest === undefined) break;
    renderCache.delete(oldest);
  }
}

function disposeOf(element: HTMLElement): void {
  const dispose = (element as { __mdDispose?: () => void }).__mdDispose;
  if (dispose) dispose();
}

function replaceTarget(target: HTMLElement, element: HTMLElement): void {
  disposeOf(target);
  target.replaceWith(element);
}

function decodeSource(encoded: string): string {
  if (!encoded) return "";
  try {
    return decodeURIComponent(encoded);
  } catch {
    return encoded;
  }
}

async function renderBlock(
  target: HTMLElement,
  fence: string,
  source: string,
  visual: VisualSettings,
  theme: "light" | "dark",
  signal: AbortSignal
): Promise<void> {
  const key = cacheKey(fence, source, visual, theme);
  const shell = createDiagramShell({ fence, source, theme, signal });
  shell.element.dataset.mdCache = key;

  const cached = renderCache.get(key);
  if (cached !== undefined) {
    shell.surface.innerHTML = cached;
    replaceTarget(target, shell.element);
    return;
  }

  replaceTarget(target, shell.element);
  if (signal.aborted) {
    shell.cleanup();
    return;
  }

  try {
    const context: RenderContext = {
      fence,
      source,
      theme,
      visual,
      signal,
      surface: shell.surface,
      toolbar: shell.toolbar,
      onCleanup: shell.onCleanup,
      setCapture: shell.setCapture,
    };
    const svg = await renderDiagram(fence, context);
    if (signal.aborted || !shell.element.isConnected) {
      shell.cleanup();
      return;
    }
    if (typeof svg === "string") {
      const clean = sanitizeSvg(svg);
      shell.surface.innerHTML = clean;
      renderCache.set(key, clean);
      trimCache();
    }
  } catch (error) {
    if (signal.aborted) {
      shell.cleanup();
      return;
    }
    shell.setError(error);
  }
}

/**
 * Turn every diagram fence under \`root\` into an interactive rendered block.
 * Never throws: failed diagrams get an inline error box containing the message
 * and the original source.
 */
export async function enhancePreview(
  root: HTMLElement,
  visual: VisualSettings,
  options: EnhanceOptions
): Promise<void> {
  if (typeof document === "undefined") return;
  injectDiagramStyles();
  const theme = options.theme;
  const signal = options.signal ?? new AbortController().signal;
  const pending: Promise<void>[] = [];

  root.querySelectorAll<HTMLElement>('pre > code[class*="language-"]').forEach((code) => {
    const pre = code.closest("pre");
    if (!pre) return;
    const match = FENCE_RE.exec(code.className);
    if (!match) return;
    const fence = match[1];
    if (!DIAGRAM_FENCES.has(fence)) return;
    pending.push(renderBlock(pre, fence, code.textContent ?? "", visual, theme, signal));
  });

  root.querySelectorAll<HTMLElement>(".md-diagram").forEach((element) => {
    const fence = element.dataset.mdFence ?? "";
    if (!fence || !DIAGRAM_FENCES.has(fence)) return;
    const source = decodeSource(element.dataset.mdSrc ?? "");
    if (element.dataset.mdCache === cacheKey(fence, source, visual, theme)) return;
    pending.push(renderBlock(element, fence, source, visual, theme, signal));
  });

  await Promise.allSettled(pending);
}

/**
 * Build a detached deep clone of the preview with diagrams ready for export:
 * inline SVGs are kept, canvas-backed diagrams (maps, 3D models) become
 * \`<img>\` data URLs captured from the live node, and UI controls are removed.
 */
export async function prepareForExport(
  root: HTMLElement,
  theme: "light" | "dark"
): Promise<HTMLElement> {
  const clone = root.cloneNode(true) as HTMLElement;
  clone.dataset.mdExportTheme = theme;
  const liveBlocks = Array.from(root.querySelectorAll<HTMLElement>(".md-diagram"));
  const cloneBlocks = Array.from(clone.querySelectorAll<HTMLElement>(".md-diagram"));

  cloneBlocks.forEach((block) => {
    block.querySelectorAll("[data-md-ui]").forEach((ui) => ui.remove());
  });

  for (let i = 0; i < liveBlocks.length && i < cloneBlocks.length; i += 1) {
    const capture = (liveBlocks[i] as { __mdCapture?: () => Promise<string | null> }).__mdCapture;
    if (!capture) continue;
    try {
      const dataUrl = await capture();
      if (!dataUrl) continue;
      const surface = cloneBlocks[i].querySelector(".md-diagram-surface");
      if (surface) {
        const image = document.createElement("img");
        image.src = dataUrl;
        image.alt = "";
        surface.replaceChildren(image);
      }
    } catch {
      /* keep whatever the clone already contains */
    }
  }

  if (typeof document !== "undefined" && "fonts" in document) {
    try {
      await document.fonts.ready;
    } catch {
      /* fonts API unavailable */
    }
  }

  await Promise.allSettled(
    Array.from(clone.querySelectorAll("img")).map((image) =>
      image.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            image.addEventListener("load", () => resolve(), { once: true });
            image.addEventListener("error", () => resolve(), { once: true });
          })
    )
  );

  return clone;
}
