import createDOMPurify from "dompurify";

/** FNV-1a 32-bit hash rendered as 8 hex chars. */
export function hashString(value: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/**
 * Sanitize an SVG string produced by a diagram engine before insertion.
 * The HTML profile is included so Mermaid's <foreignObject> labels survive;
 * DOMPurify still strips scripts and event handlers.
 */
export function sanitizeSvg(svg: string): string {
  try {
    return createDOMPurify().sanitize(svg, {
      USE_PROFILES: { svg: true, svgFilters: true, html: true },
    }) as string;
  } catch {
    return svg;
  }
}

/** Remove script tags, event handler attributes and javascript: URLs from a live SVG tree. */
export function scrubSvgTree(root: Element): void {
  root.querySelectorAll("script").forEach((node) => node.remove());
  root.querySelectorAll("*").forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith("on")) {
        el.removeAttribute(attr.name);
      } else if (
        (name === "href" || name === "xlink:href" || name === "src") &&
        /^\s*javascript:/i.test(attr.value)
      ) {
        el.removeAttribute(attr.name);
      }
    }
  });
}

/** Build the red inline error box shown when a diagram fails to render. */
export function buildErrorBox(
  fence: string,
  message: string,
  source: string
): HTMLElement {
  const box = document.createElement("div");
  box.className = "md-error-box";
  const title = document.createElement("div");
  title.className = "md-error-title";
  title.textContent = fence + " could not be rendered";
  const msg = document.createElement("pre");
  msg.className = "md-error-message";
  msg.textContent = message;
  const src = document.createElement("pre");
  src.className = "md-error-source";
  src.textContent = source.length > 4000 ? source.slice(0, 4000) + "\n\u2026" : source;
  box.append(title, msg, src);
  return box;
}

export function serializeSvg(svg: SVGSVGElement): string {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
  return new XMLSerializer().serializeToString(clone);
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not load image"));
    image.src = src;
  });
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  type = "image/png"
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Encoding failed"))),
      type
    );
  });
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [head, body] = dataUrl.split(",", 2);
  const mime = /data:([^;]+)/.exec(head)?.[1] ?? "image/png";
  if (head.includes(";base64")) {
    const binary = atob(body);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  }
  return new Blob([decodeURIComponent(body)], { type: mime });
}

/** Rasterize an inline SVG element to a PNG blob at the given scale. */
export async function svgToPngBlob(
  svg: SVGSVGElement,
  options: { scale: number; background: string }
): Promise<Blob> {
  const rect = svg.getBoundingClientRect();
  const viewBox = svg.viewBox?.baseVal;
  const width = Math.max(
    1,
    Math.round(rect.width || viewBox?.width || Number(svg.getAttribute("width")) || 640)
  );
  const height = Math.max(
    1,
    Math.round(rect.height || viewBox?.height || Number(svg.getAttribute("height")) || 400)
  );
  const source = serializeSvg(svg);
  const image = await loadImage(
    "data:image/svg+xml;charset=utf-8," + encodeURIComponent(source)
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * options.scale));
  canvas.height = Math.max(1, Math.round(height * options.scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D context unavailable");
  context.fillStyle = options.background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvasToBlob(canvas);
}

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function sanitizeFilename(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|]+/g, "_").trim();
  return cleaned || "diagram";
}

let stylesInjected = false;

/** Inject the diagram stylesheet once per document. */
export function injectDiagramStyles(): void {
  if (stylesInjected || typeof document === "undefined") return;
  stylesInjected = true;
  const style = document.createElement("style");
  style.id = "md-diagram-styles";
  style.textContent = DIAGRAM_CSS;
  document.head.appendChild(style);
}

const DIAGRAM_CSS = [
  ".md-diagram{position:relative;margin:1.25rem 0;border:1px solid #e5e7eb;border-radius:10px;overflow:hidden;background:#fff}",
  ".md-diagram[data-md-theme=dark]{border-color:#30363d;background:#0d1117}",
  ".md-diagram-toolbar{display:flex;align-items:center;gap:4px;flex-wrap:wrap;padding:4px 6px;border-bottom:1px solid #eceef1;background:#f8f9fb}",
  ".md-diagram[data-md-theme=dark] .md-diagram-toolbar{border-color:#30363d;background:#161b22}",
  ".md-diagram-label{margin-right:auto;font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#6b7280}",
  ".md-diagram[data-md-theme=dark] .md-diagram-label{color:#8b949e}",
  ".md-diagram-toolbar button{appearance:none;border:1px solid transparent;background:transparent;color:#374151;font:inherit;font-size:12px;line-height:1;padding:4px 8px;border-radius:6px;cursor:pointer;white-space:nowrap}",
  ".md-diagram-toolbar button:hover{background:#eceff3}",
  ".md-diagram-toolbar button[aria-pressed=true]{background:#e2e8f0;color:#111827}",
  ".md-diagram[data-md-theme=dark] .md-diagram-toolbar button{color:#c9d1d9}",
  ".md-diagram[data-md-theme=dark] .md-diagram-toolbar button:hover{background:#21262d}",
  ".md-diagram[data-md-theme=dark] .md-diagram-toolbar button[aria-pressed=true]{background:#30363d;color:#f0f6fc}",
  ".md-diagram-surface{display:flex;justify-content:center;padding:14px;overflow:auto}",
  ".md-diagram-surface svg{max-width:100%;height:auto}",
  ".md-diagram-surface .md-map{width:100%;height:360px;border-radius:6px;overflow:hidden}",
  ".md-diagram-surface .md-markmap{width:100%;height:340px}",
  ".md-diagram-surface .md-stl{width:100%;height:360px}",
  ".md-diagram-surface .md-stl canvas{display:block;width:100%;height:100%}",
  ".md-diagram-status{padding:14px;color:#6b7280;font-size:13px;text-align:center}",
  ".md-error-box{padding:12px 14px;border-left:3px solid #c5030c;background:rgba(197,3,12,.06);border-radius:6px;font-size:13px}",
  ".md-error-title{font-weight:600;color:#c5030c;margin-bottom:6px}",
  ".md-error-message{margin:0 0 8px;white-space:pre-wrap;word-break:break-word;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;color:#7f1d1d}",
  ".md-error-source{margin:0;max-height:180px;overflow:auto;white-space:pre-wrap;word-break:break-word;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;color:#4b5563;background:rgba(0,0,0,.04);padding:8px;border-radius:6px}",
  ".md-kroki-consent{display:flex;flex-direction:column;gap:10px;padding:14px;font-size:13px;color:#374151;text-align:left}",
  ".md-diagram[data-md-theme=dark] .md-kroki-consent{color:#c9d1d9}",
  ".md-kroki-actions{display:flex;gap:8px}",
  ".md-kroki-actions button{appearance:none;border:1px solid #d0d7de;background:#fff;color:#24292f;font:inherit;font-size:12px;padding:5px 12px;border-radius:6px;cursor:pointer}",
  ".md-kroki-actions button:hover{background:#f3f4f6}",
  ".md-diagram[data-md-theme=dark] .md-kroki-actions button{background:#21262d;border-color:#30363d;color:#c9d1d9}",
  ".md-diagram-viewer{position:fixed;inset:0;z-index:80;display:flex;flex-direction:column;background:rgba(8,10,14,.72)}",
  ".md-diagram-viewer-bar{display:flex;align-items:center;gap:10px;padding:10px 16px;color:#f8fafc;font-size:13px}",
  ".md-viewer-spacer{margin-left:auto}",
  ".md-diagram-viewer-bar button{appearance:none;border:1px solid rgba(248,250,252,.35);background:rgba(248,250,252,.08);color:#f8fafc;font:inherit;font-size:12px;padding:5px 12px;border-radius:6px;cursor:pointer}",
  ".md-diagram-viewer-bar button:hover{background:rgba(248,250,252,.18)}",
  ".md-diagram-viewer-stage{flex:1;display:flex;align-items:center;justify-content:center;overflow:hidden;cursor:grab;touch-action:none}",
  ".md-diagram-viewer-stage.grabbing{cursor:grabbing}",
  ".md-diagram-viewer-content{transform-origin:center center;will-change:transform;max-width:90vw;max-height:82vh}",
  ".md-diagram-viewer-content svg{max-width:none;height:auto;background:#fff;border-radius:8px;padding:10px}",
  ".md-diagram-viewer-content img{display:block;border-radius:8px;background:#fff;max-width:90vw;max-height:82vh}",
].join("\n");
