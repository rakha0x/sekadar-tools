"use client";

import {
  buildErrorBox,
  dataUrlToBlob,
  downloadBlob,
  sanitizeFilename,
  serializeSvg,
  svgToPngBlob,
} from "../_lib/diagrams/util";

export interface DiagramShell {
  element: HTMLDivElement;
  toolbar: HTMLDivElement;
  surface: HTMLDivElement;
  setError(error: unknown): void;
  setCapture(fn: (() => Promise<string | null>) | null): void;
  onCleanup(fn: () => void): void;
  cleanup(): void;
}

interface DiagramElement extends HTMLDivElement {
  __mdDispose?: () => void;
  __mdCapture?: () => Promise<string | null>;
}

interface ShellInit {
  fence: string;
  source: string;
  theme: "light" | "dark";
  signal: AbortSignal;
}

let shellStylesInjected = false;

/** Show a "Rendering…" hint while a diagram's surface is still empty. */
function ensureShellStyles(): void {
  if (shellStylesInjected || typeof document === "undefined") return;
  shellStylesInjected = true;
  const style = document.createElement("style");
  style.id = "md-diagram-shell-styles";
  style.textContent =
    '.md-diagram-surface:empty::before{content:"Rendering…";display:block;color:#6b7280;font-size:13px;text-align:center;padding:14px}';
  document.head.appendChild(style);
}

function backgroundFor(theme: "light" | "dark"): string {
  return theme === "dark" ? "#0d1117" : "#ffffff";
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function createDiagramShell(init: ShellInit): DiagramShell {
  ensureShellStyles();
  const { fence, source, theme, signal } = init;
  const element = document.createElement("div") as DiagramElement;
  element.className = "md-diagram";
  element.dataset.mdFence = fence;
  element.dataset.mdSrc = encodeURIComponent(source);
  element.dataset.mdTheme = theme;

  const toolbar = document.createElement("div");
  toolbar.className = "md-diagram-toolbar";
  toolbar.dataset.mdUi = "";

  const label = document.createElement("span");
  label.className = "md-diagram-label";
  label.textContent = fence;
  toolbar.appendChild(label);

  const surface = document.createElement("div");
  surface.className = "md-diagram-surface";

  element.append(toolbar, surface);

  const cleanups: Array<() => void> = [];
  let disposed = false;
  let capture: (() => Promise<string | null>) | null = null;
  let viewer: HTMLDivElement | null = null;

  const closeViewer = (): void => {
    if (viewer) {
      viewer.remove();
      viewer = null;
    }
  };

  const cleanup = (): void => {
    if (disposed) return;
    disposed = true;
    closeViewer();
    while (cleanups.length) {
      const fn = cleanups.pop();
      try {
        fn?.();
      } catch {
        /* one cleanup must not stop the rest */
      }
    }
  };
  element.__mdDispose = cleanup;
  signal.addEventListener("abort", cleanup, { once: true });

  const setCapture = (fn: (() => Promise<string | null>) | null): void => {
    capture = fn;
    element.__mdCapture = fn ?? undefined;
  };

  const rasterize = async (): Promise<Blob> => {
    const svg = surface.querySelector("svg");
    if (svg) {
      return svgToPngBlob(svg, { scale: 2, background: backgroundFor(theme) });
    }
    if (capture) {
      const dataUrl = await capture();
      if (dataUrl) return dataUrlToBlob(dataUrl);
    }
    const { toPng } = await import("html-to-image");
    const dataUrl = await toPng(surface, {
      pixelRatio: 2,
      backgroundColor: backgroundFor(theme),
      cacheBust: true,
    });
    return dataUrlToBlob(dataUrl);
  };

  const addButton = (text: string, onClick: () => void): HTMLButtonElement => {
    const node = document.createElement("button");
    node.type = "button";
    node.textContent = text;
    node.addEventListener("click", onClick);
    toolbar.appendChild(node);
    return node;
  };

  addButton("Copy source", () => {
    const clip = navigator.clipboard;
    if (clip) void clip.writeText(source).catch(() => undefined);
  });

  addButton("Copy image", () => {
    void (async () => {
      const clip = navigator.clipboard;
      if (!clip || typeof ClipboardItem === "undefined") return;
      try {
        const blob = await rasterize();
        await clip.write([new ClipboardItem({ "image/png": blob })]);
      } catch {
        /* clipboard may reject without a user gesture */
      }
    })();
  });

  addButton("PNG", () => {
    void (async () => {
      try {
        const blob = await rasterize();
        downloadBlob(blob, sanitizeFilename(fence) + "-diagram.png");
      } catch {
        /* capture failed */
      }
    })();
  });

  const svgButton = addButton("SVG", () => {
    const svg = surface.querySelector("svg");
    if (!svg) return;
    const blob = new Blob([serializeSvg(svg)], { type: "image/svg+xml" });
    downloadBlob(blob, sanitizeFilename(fence) + "-diagram.svg");
  });
  svgButton.hidden = true;

  const observer = new MutationObserver(() => {
    svgButton.hidden = !surface.querySelector("svg");
  });
  observer.observe(surface, { childList: true, subtree: true });
  cleanups.push(() => observer.disconnect());

  addButton("View", openViewer);

  function openViewer(): void {
    closeViewer();
    const sourceSvg = surface.querySelector("svg");
    if (!sourceSvg) return;

    let scale = 1;
    let offsetX = 0;
    let offsetY = 0;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const overlay = document.createElement("div");
    overlay.className = "md-diagram-viewer";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", fence + " viewer");

    const bar = document.createElement("div");
    bar.className = "md-diagram-viewer-bar";
    bar.dataset.mdUi = "";
    const title = document.createElement("span");
    title.textContent = fence;
    bar.appendChild(title);
    const spacer = document.createElement("span");
    spacer.className = "md-viewer-spacer";
    bar.appendChild(spacer);

    const stage = document.createElement("div");
    stage.className = "md-diagram-viewer-stage";
    const content = document.createElement("div");
    content.className = "md-diagram-viewer-content";
    content.appendChild(sourceSvg.cloneNode(true));
    stage.appendChild(content);

    const apply = (): void => {
      content.style.transform =
        "translate(" + offsetX + "px, " + offsetY + "px) scale(" + scale + ")";
    };

    const barButton = (text: string, onClick: () => void): void => {
      const node = document.createElement("button");
      node.type = "button";
      node.textContent = text;
      node.addEventListener("click", onClick);
      bar.appendChild(node);
    };
    barButton("Zoom out", () => {
      scale = Math.max(0.2, scale / 1.25);
      apply();
    });
    barButton("Zoom in", () => {
      scale = Math.min(8, scale * 1.25);
      apply();
    });
    barButton("Reset", () => {
      scale = 1;
      offsetX = 0;
      offsetY = 0;
      apply();
    });
    barButton("Close", closeViewer);

    stage.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        scale = Math.min(8, Math.max(0.2, scale * Math.exp(-event.deltaY * 0.0015)));
        apply();
      },
      { passive: false }
    );
    stage.addEventListener("pointerdown", (event) => {
      dragging = true;
      lastX = event.clientX;
      lastY = event.clientY;
      stage.classList.add("grabbing");
      stage.setPointerCapture(event.pointerId);
    });
    stage.addEventListener("pointermove", (event) => {
      if (!dragging) return;
      offsetX += event.clientX - lastX;
      offsetY += event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      apply();
    });
    const endDrag = (): void => {
      dragging = false;
      stage.classList.remove("grabbing");
    };
    stage.addEventListener("pointerup", endDrag);
    stage.addEventListener("pointercancel", endDrag);
    overlay.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        closeViewer();
      }
    });

    overlay.append(bar, stage);
    overlay.tabIndex = -1;
    document.body.appendChild(overlay);
    viewer = overlay;
    overlay.focus();
  }

  return {
    element,
    toolbar,
    surface,
    setError: (error: unknown): void => {
      if (disposed) return;
      surface.replaceChildren(buildErrorBox(fence, messageOf(error), source));
    },
    setCapture,
    onCleanup: (fn: () => void): void => {
      cleanups.push(fn);
    },
    cleanup,
  };
}
