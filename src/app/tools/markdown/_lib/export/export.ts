import { LS } from "../constants";
import { DEFAULT_VISUAL_SETTINGS, type VisualSettings } from "../types";
import { previewCss } from "../../_components/preview-styles";
import { saveBlob, sanitizeFilename } from "./filenames";

type Appearance = "light" | "dark";

/**
 * Hardcoded KaTeX version (must match the installed `katex` dependency).
 * The standalone HTML export only pulls KaTeX's CSS from the CDN when the
 * document actually contains math, and everything else is fully self-contained.
 */
const KATEX_VERSION = "0.18.10";
const KATEX_CSS = `https://cdn.jsdelivr.net/npm/katex@${KATEX_VERSION}/dist/katex.min.css`;

const CSP =
  "default-src 'none'; img-src data: https:; media-src https:; " +
  "style-src 'unsafe-inline' https://cdn.jsdelivr.net; font-src https://cdn.jsdelivr.net data:";

const PNG_BG: Record<Appearance, string> = {
  light: "#ffffff",
  dark: "#0d1117",
};

const PRINT_CSS = `
@page { margin: 16mm; }
body { font-size: 10pt; }
main.md-preview { max-width: none; margin: 0; padding: 0; }
thead { display: table-header-group; }
pre, code { white-space: pre-wrap; overflow-wrap: anywhere; }
h1, h2, h3 { break-after: avoid; }
tr, img, figure, .md-diagram { break-inside: avoid; }
.md-preview > * { content-visibility: visible !important; }
`;

function readVisualSettings(): VisualSettings {
  let parsed: Partial<VisualSettings> = {};
  try {
    const raw = localStorage.getItem(LS.visual);
    if (raw) parsed = JSON.parse(raw) as Partial<VisualSettings>;
  } catch {
    parsed = {};
  }
  return { ...DEFAULT_VISUAL_SETTINGS, ...parsed };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function appearanceVars(appearance: Appearance): string {
  const colors =
    appearance === "dark"
      ? "--background: oklch(0.145 0 0); --foreground: oklch(0.985 0 0); --muted: oklch(0.269 0 0); --muted-foreground: oklch(0.708 0 0); --accent: oklch(0.269 0 0); --border: oklch(1 0 0 / 10%);"
      : "--background: oklch(1 0 0); --foreground: oklch(0.145 0 0); --muted: oklch(0.97 0 0); --muted-foreground: oklch(0.556 0 0); --accent: oklch(0.97 0 0); --border: oklch(0.922 0 0);";
  const fonts =
    "--font-aleo: Georgia, \"Times New Roman\", serif; " +
    "--font-jetbrains-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, \"Liberation Mono\", monospace;";
  return `${colors} ${fonts}`;
}

const BASE_CSS = `
html { background: var(--background); }
body { margin: 0; color: var(--foreground); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
`;

/**
 * CSS block used by the off-screen export hosts so the prepared preview clone
 * renders with the requested appearance regardless of the app's current theme.
 */
function exportCss(appearance: Appearance, visual: VisualSettings, widthPx: number): string {
  return [
    `.md-export-host { ${appearanceVars(appearance)} }`,
    BASE_CSS,
    `.md-export-host .md-preview { max-width: ${widthPx}px; margin: 0 auto; padding: 32px; }`,
    previewCss(visual),
    `.md-export-host .md-preview > * { content-visibility: visible !important; }`,
  ].join("\n");
}

/**
 * Build the standalone, offline HTML document used for HTML export and the
 * "standard" (print-to-PDF) mode. Diagrams are already inlined by the caller
 * via slice D's `prepareForExport`.
 */
function buildStandaloneHtml(
  prepared: HTMLElement,
  title: string,
  appearance: Appearance,
  visual: VisualSettings,
  extraCss = ""
): string {
  const hasMath = prepared.querySelector(".katex") !== null;
  const katexLink = hasMath
    ? `  <link rel="stylesheet" href="${KATEX_CSS}" />\n`
    : "";
  return `<!doctype html>
<html lang="en" data-theme="${appearance}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta http-equiv="Content-Security-Policy" content="${CSP}" />
<title>${escapeHtml(title)}</title>
${katexLink}<style>
[data-theme="${appearance}"] { ${appearanceVars(appearance)} }
${BASE_CSS}
main.md-preview { max-width: 880px; margin: 0 auto; padding: 32px; }
${previewCss(visual)}
${extraCss}
</style>
</head>
<body>
<main class="md-preview">${prepared.innerHTML}</main>
</body>
</html>`;
}

/**
 * Ask slice D to produce an export-ready detached clone of the live preview.
 * The import is wrapped so a failure to bundle the diagram stack degrades
 * gracefully to a plain deep clone (raw diagram fences stay as `<pre>`).
 */
async function prepareRoot(previewRoot: HTMLElement, appearance: Appearance): Promise<HTMLElement> {
  try {
    const { prepareForExport } = await import("../diagrams/enhance");
    return await prepareForExport(previewRoot, appearance);
  } catch {
    return previewRoot.cloneNode(true) as HTMLElement;
  }
}

async function waitForImages(root: ParentNode): Promise<void> {
  const images = Array.from(root.querySelectorAll("img")) as HTMLImageElement[];
  if (images.length === 0) return;
  await Promise.all(
    images.map((image) => {
      const { promise, resolve } = Promise.withResolvers<void>();
      if (image.complete && image.naturalWidth > 0) {
        resolve();
        return promise;
      }
      const timer = window.setTimeout(resolve, 4000);
      const done = () => {
        window.clearTimeout(timer);
        resolve();
      };
      image.addEventListener("load", done, { once: true });
      image.addEventListener("error", done, { once: true });
      image.decode().catch(done);
      return promise;
    })
  );
}

function dataUrlToBlob(dataUrl: string, fallbackType: string): Blob {
  const comma = dataUrl.indexOf(",");
  const meta = dataUrl.slice(0, comma);
  const b64 = dataUrl.slice(comma + 1);
  const match = /^data:(.*);base64$/.exec(meta);
  const type = (match && match[1]) || fallbackType;
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type });
}

function abortError(): DOMException {
  return new DOMException("The operation was aborted.", "AbortError");
}

/**
 * Mount a detached `prepared` clone in an off-screen, themed host. The host is
 * 880px wide (PNG) and auto-height. Caller is responsible for removing it.
 */
function mountPngHost(prepared: HTMLElement, appearance: Appearance, visual: VisualSettings): HTMLElement {
  const host = document.createElement("div");
  host.className = "md-export-host";
  host.setAttribute("data-theme", appearance);
  host.style.position = "fixed";
  host.style.left = "-100000px";
  host.style.top = "0";
  host.style.width = "880px";
  host.style.zIndex = "-1";
  host.style.pointerEvents = "none";
  host.style.background = PNG_BG[appearance];
  const style = document.createElement("style");
  style.textContent = exportCss(appearance, visual, 880);
  host.appendChild(style);
  host.appendChild(prepared);
  document.body.appendChild(host);
  return host;
}

/**
 * Mount a pagination host: 794px wide (A4 @ 96 dpi), `overflow:hidden`, with an
 * inner positioned wrapper the caller shifts up by the page offset. Caller
 * removes the host when done.
 */
function mountPageHost(prepared: HTMLElement, appearance: Appearance, visual: VisualSettings): HTMLElement {
  const host = document.createElement("div");
  host.className = "md-export-host";
  host.setAttribute("data-theme", appearance);
  host.style.position = "fixed";
  host.style.left = "-100000px";
  host.style.top = "0";
  host.style.width = "794px";
  host.style.overflow = "hidden";
  host.style.zIndex = "-1";
  host.style.pointerEvents = "none";
  host.style.background = PNG_BG[appearance];
  const style = document.createElement("style");
  style.textContent = exportCss(appearance, visual, 794);
  host.appendChild(style);
  const inner = document.createElement("div");
  inner.className = "md-export-inner";
  inner.style.position = "relative";
  inner.style.width = "794px";
  inner.style.background = PNG_BG[appearance];
  inner.appendChild(prepared);
  host.appendChild(inner);
  document.body.appendChild(host);
  return host;
}

/**
 * Greedy page-break selection: walk top-level block boundaries and cut at the
 * largest boundary that fits within `cur + pageHeight`. A single block taller
 * than a page is simply cut every `pageHeight` px.
 */
function computePageStarts(boundaries: number[], totalHeight: number, pageHeight: number): number[] {
  const starts = [0];
  let cur = 0;
  let idx = 0;
  while (true) {
    if (totalHeight - cur <= pageHeight + 1) break;
    const limit = cur + pageHeight;
    let next = limit;
    let j = idx;
    while (j < boundaries.length && boundaries[j] <= limit) {
      next = boundaries[j];
      j += 1;
    }
    if (next <= cur) next = limit;
    starts.push(next);
    cur = next;
    while (idx < boundaries.length && boundaries[idx] <= cur) idx += 1;
  }
  return starts;
}

export function exportMarkdown(title: string, text: string): void {
  const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
  saveBlob(blob, sanitizeFilename(title) + ".md");
}

export async function exportHtml(o: {
  title: string;
  text: string;
  previewRoot: HTMLElement;
  appearance: "light" | "dark";
}): Promise<void> {
  const { title, previewRoot, appearance } = o;
  const prepared = await prepareRoot(previewRoot, appearance);
  const visual = readVisualSettings();
  const html = buildStandaloneHtml(prepared, title, appearance, visual);
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  saveBlob(blob, sanitizeFilename(title) + ".html");
}

export async function exportPng(o: {
  title: string;
  previewRoot: HTMLElement;
  appearance: "light" | "dark";
  signal: AbortSignal;
  onProgress(p: number): void;
}): Promise<void> {
  const { title, previewRoot, appearance, signal, onProgress } = o;
  onProgress(0.05);
  const prepared = await prepareRoot(previewRoot, appearance);
  if (signal.aborted) throw abortError();
  onProgress(0.2);
  const visual = readVisualSettings();
  const host = mountPngHost(prepared, appearance, visual);
  try {
    await document.fonts.ready;
    await waitForImages(host);
    if (prepared.scrollHeight > 16384) {
      throw new Error("Document is too tall for a single PNG; use PDF");
    }
    onProgress(0.45);
    // Lazy: html-to-image is a heavy renderer the plan keeps out of the app's
    // main chunk (heavy libs load on first use only).
    const { toPng } = await import("html-to-image");
    const dataUrl = await toPng(host, {
      pixelRatio: 2,
      backgroundColor: PNG_BG[appearance],
      cacheBust: true,
    });
    if (signal.aborted) throw abortError();
    onProgress(0.85);
    const blob = dataUrlToBlob(dataUrl, "image/png");
    saveBlob(blob, sanitizeFilename(title) + ".png");
    onProgress(1);
  } finally {
    if (host.isConnected) document.body.removeChild(host);
  }
}

async function exportPdfStandard(o: {
  mode: "standard" | "rendered";
  title: string;
  previewRoot: HTMLElement;
  appearance: "light" | "dark";
  signal: AbortSignal;
  onProgress(p: number): void;
}): Promise<void> {
  const { title, previewRoot, appearance, signal, onProgress } = o;
  onProgress(0.1);
  const prepared = await prepareRoot(previewRoot, appearance);
  if (signal.aborted) return;
  onProgress(0.4);
  const visual = readVisualSettings();
  const html = buildStandaloneHtml(prepared, title, appearance, visual, PRINT_CSS);
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.left = "-100000px";
  iframe.style.top = "0";
  iframe.style.width = "800px";
  iframe.style.height = "600px";
  iframe.style.border = "0";
  iframe.title = "Markdown print preview";
  iframe.srcdoc = html;
  document.body.appendChild(iframe);
  try {
    const win = iframe.contentWindow;
    const doc = iframe.contentDocument;
    const load = Promise.withResolvers<void>();
    if (doc?.readyState === "complete") {
      load.resolve();
    } else {
      iframe.addEventListener("load", () => load.resolve(), { once: true });
    }
    await load.promise;
    if (signal.aborted) return;
    onProgress(0.7);
    if (doc?.fonts) await doc.fonts.ready.catch(() => undefined);
    await waitForImages(doc ?? document).catch(() => undefined);
    if (!win) return;
    const cleanup = () => {
      if (iframe.isConnected) iframe.remove();
    };
    win.addEventListener("afterprint", cleanup, { once: true });
    win.print();
    onProgress(1);
    cleanup();
  } finally {
    if (iframe.isConnected) iframe.remove();
  }
}

async function exportPdfRendered(o: {
  mode: "standard" | "rendered";
  title: string;
  previewRoot: HTMLElement;
  appearance: "light" | "dark";
  signal: AbortSignal;
  onProgress(p: number): void;
}): Promise<void> {
  const { title, previewRoot, appearance, signal, onProgress } = o;
  onProgress(0.05);
  const prepared = await prepareRoot(previewRoot, appearance);
  if (signal.aborted) throw abortError();
  onProgress(0.2);
  const visual = readVisualSettings();
  const host = mountPageHost(prepared, appearance, visual);
  const inner = host.querySelector(".md-export-inner") as HTMLElement;
  // Lazy: heavy renderer + jsPDF stay out of the app's main chunk (plan:
  // heavy libs load on first use only).
  const { toCanvas } = await import("html-to-image");
  const { jsPDF } = await import("jspdf");
  const pageHeightPx = 1043;
  const bg = PNG_BG[appearance];
  try {
    await document.fonts.ready;
    await waitForImages(host);
    const children = Array.from(prepared.children) as HTMLElement[];
    const boundaries = children
      .map((el) => el.offsetTop + el.offsetHeight)
      .filter((n) => n > 0);
    const totalHeight = Math.max(prepared.scrollHeight, ...(boundaries.length ? boundaries : [0]), 1);
    const starts = computePageStarts(boundaries, totalHeight, pageHeightPx);
    const pdf = new jsPDF({ unit: "pt", format: "a4" });
    const pageWpt = pdf.internal.pageSize.getWidth();
    const pageHpt = pdf.internal.pageSize.getHeight();
    for (let k = 0; k < starts.length; k += 1) {
      if (signal.aborted) throw abortError();
      const y0 = starts[k];
      const y1 = k < starts.length - 1 ? starts[k + 1] : totalHeight;
      inner.style.top = `${-y0}px`;
      host.style.height = `${y1 - y0}px`;
      onProgress(((k + 1) / starts.length) * 0.9);
      const canvas = await toCanvas(host, {
        pixelRatio: 2,
        backgroundColor: bg,
        cacheBust: true,
      });
      const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
      if (k > 0) pdf.addPage();
      const hpt = (y1 - y0) * 0.75;
      const y = (pageHpt - hpt) / 2;
      pdf.addImage(dataUrl, "JPEG", 0, y, pageWpt, hpt);
    }
    onProgress(0.99);
    const blob = pdf.output("blob");
    saveBlob(blob, sanitizeFilename(title) + ".pdf");
    onProgress(1);
  } finally {
    if (host.isConnected) document.body.removeChild(host);
  }
}

export async function exportPdf(o: {
  mode: "standard" | "rendered";
  title: string;
  previewRoot: HTMLElement;
  appearance: "light" | "dark";
  signal: AbortSignal;
  onProgress(p: number): void;
}): Promise<void> {
  return o.mode === "rendered" ? exportPdfRendered(o) : exportPdfStandard(o);
}
