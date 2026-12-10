import type { GeoJSON, Map as LeafletMap } from "leaflet";
import type { Material, Mesh } from "three";
import type { VisualSettings } from "../types";
import { LIMITS, LS } from "../constants";
import { buildErrorBox, sanitizeSvg, scrubSvgTree } from "./util";
import "leaflet/dist/leaflet.css";

export interface RenderContext {
  fence: string;
  source: string;
  theme: "light" | "dark";
  visual: VisualSettings;
  signal: AbortSignal;
  surface: HTMLElement;
  toolbar: HTMLElement;
  onCleanup(fn: () => void): void;
  setCapture(fn: (() => Promise<string | null>) | null): void;
}

export type DiagramRenderer = (ctx: RenderContext) => Promise<string | null>;

const RENDERERS: Record<string, DiagramRenderer> = {
  mermaid: renderMermaid,
  graphviz: renderGraphviz,
  dot: renderGraphviz,
  plantuml: renderPlantuml,
  d2: renderD2,
  "vega-lite": renderVegaLite,
  vegalite: renderVegaLite,
  wavedrom: renderWaveDrom,
  markmap: renderMarkmap,
  geojson: renderGeo,
  topojson: renderGeo,
  stl: renderStl,
  abc: renderAbc,
};

export const DIAGRAM_FENCES: ReadonlySet<string> = new Set(Object.keys(RENDERERS));

export function hasRenderer(fence: string): boolean {
  return fence in RENDERERS;
}

export async function renderDiagram(
  fence: string,
  ctx: RenderContext
): Promise<string | null> {
  const renderer = RENDERERS[fence];
  if (!renderer) throw new Error('No renderer for "' + fence + '"');
  return renderer(ctx);
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function formatBytes(n: number): string {
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KiB";
  return (n / (1024 * 1024)).toFixed(1) + " MiB";
}

function statusNode(text: string): HTMLElement {
  const node = document.createElement("div");
  node.className = "md-diagram-status";
  node.textContent = text;
  return node;
}

/* ------------------------------------------------------------------ Mermaid */

let mermaidInitKey: string | null = null;
let mermaidCounter = 0;

async function renderMermaid(ctx: RenderContext): Promise<string> {
  const { default: mermaid } = await import("mermaid");
  const initKey = [ctx.theme, ctx.visual.mermaidTheme, ctx.visual.mermaidStyle].join("|");
  if (initKey !== mermaidInitKey) {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      theme: ctx.theme === "dark" ? "dark" : ctx.visual.mermaidTheme,
      look: ctx.visual.mermaidStyle,
    });
    mermaidInitKey = initKey;
  }
  mermaidCounter += 1;
  const id = "md-mermaid-" + Date.now().toString(36) + "-" + mermaidCounter;
  const { svg } = await mermaid.render(id, ctx.source);
  return svg;
}

/* ----------------------------------------------------------------- Graphviz */

type VizInstance = import("@viz-js/viz").Viz;

let vizPromise: Promise<VizInstance> | null = null;

function getViz(): Promise<VizInstance> {
  if (!vizPromise) {
    vizPromise = import("@viz-js/viz").then((mod) => mod.instance());
  }
  return vizPromise;
}

async function renderGraphviz(ctx: RenderContext): Promise<string> {
  const viz = await getViz();
  return viz.renderString(ctx.source, { format: "svg" });
}

/* ----------------------------------------------------------------------- D2 */

type D2Instance = import("@terrastruct/d2").D2;

let d2Instance: D2Instance | null = null;

async function getD2(): Promise<D2Instance> {
  if (!d2Instance) {
    const mod = await import("@terrastruct/d2");
    d2Instance = new mod.D2();
  }
  return d2Instance;
}

async function renderD2(ctx: RenderContext): Promise<string> {
  const d2 = await getD2();
  try {
    return await d2.renderSVG(ctx.source);
  } catch (error) {
    d2Instance = null;
    try {
      await d2.dispose();
    } catch {
      /* already gone */
    }
    throw error;
  }
}

/* ----------------------------------------------------------------- Vega-Lite */

async function renderVegaLite(ctx: RenderContext): Promise<null> {
  const { default: embed } = await import("vega-embed");
  const spec = JSON.parse(ctx.source) as Record<string, unknown>;
  const result = await embed(ctx.surface, spec, {
    actions: false,
    renderer: "svg",
    theme: ctx.theme === "dark" ? "dark" : undefined,
  });
  ctx.onCleanup(() => {
    try {
      result.view.finalize();
    } catch {
      /* already finalized */
    }
  });
  return null;
}

/* ----------------------------------------------------------------- WaveDrom */

interface WavedromApi {
  renderAny(index: number, source: unknown, waveSkin: unknown, a?: boolean, b?: boolean): unknown[];
  waveSkin: unknown;
  onml: { stringify(node: unknown): string };
  evaSource(text: string): unknown;
}

async function renderWaveDrom(ctx: RenderContext): Promise<string> {
  const mod = await import("wavedrom");
  const WaveDrom = (mod as unknown as { default?: WavedromApi }).default ?? (mod as unknown as WavedromApi);
  const source =
    typeof WaveDrom.evaSource === "function"
      ? WaveDrom.evaSource(ctx.source)
      : (JSON.parse(ctx.source) as unknown);
  const tree = WaveDrom.renderAny(0, source, WaveDrom.waveSkin);
  return WaveDrom.onml.stringify(tree);
}

/* ------------------------------------------------------------------ Markmap */

async function renderMarkmap(ctx: RenderContext): Promise<null> {
  const { Transformer } = await import("markmap-lib");
  const { Markmap } = await import("markmap-view");
  const transformer = new Transformer();
  const { root } = transformer.transform(ctx.source);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg") as SVGSVGElement;
  svg.setAttribute("class", "md-markmap");
  ctx.surface.appendChild(svg);
  const markmap = Markmap.create(svg, { autoFit: true, duration: 0 }, root);
  ctx.onCleanup(() => {
    try {
      markmap.destroy();
    } catch {
      /* already destroyed */
    }
  });
  return null;
}

/* ------------------------------------------------------------------- Leaflet */

async function renderGeo(ctx: RenderContext): Promise<null> {
  const leaflet = await import("leaflet");
  const L = (leaflet as unknown as { default?: typeof leaflet }).default ?? leaflet;
  const container = document.createElement("div");
  container.className = "md-map";
  ctx.surface.appendChild(container);
  const map: LeafletMap = L.map(container, { zoomControl: true, attributionControl: true });
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
    crossOrigin: true,
  }).addTo(map);
  const data = JSON.parse(ctx.source) as unknown;
  let layer: GeoJSON;
  if (ctx.fence === "topojson") {
    const { feature } = await import("topojson-client");
    const topology = data as { objects: Record<string, unknown> };
    const key = topology.objects ? Object.keys(topology.objects)[0] : undefined;
    const object = key ? topology.objects[key] : undefined;
    layer = L.geoJSON(feature(topology as never, object as never) as never);
  } else {
    layer = L.geoJSON(data as never);
  }
  layer.addTo(map);
  try {
    const bounds = layer.getBounds();
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [16, 16], maxZoom: 14 });
    else map.setView([0, 0], 2);
  } catch {
    map.setView([0, 0], 2);
  }
  ctx.setCapture(async () => {
    try {
      const { toPng } = await import("html-to-image");
      return await toPng(container, {
        backgroundColor: ctx.theme === "dark" ? "#0d1117" : "#ffffff",
        cacheBust: true,
      });
    } catch {
      return null;
    }
  });
  ctx.onCleanup(() => {
    try {
      map.remove();
    } catch {
      /* already removed */
    }
  });
  return null;
}

/* ----------------------------------------------------------------------- STL */

async function renderStl(ctx: RenderContext): Promise<null> {
  const bytes = new TextEncoder().encode(ctx.source);
  if (bytes.byteLength > LIMITS.stlSourceBytes) {
    throw new Error(
      "STL source is " + formatBytes(bytes.byteLength) + "; the limit is " + formatBytes(LIMITS.stlSourceBytes) + "."
    );
  }
  if (!/^\s*solid\b/i.test(ctx.source)) {
    throw new Error("Only ASCII STL sources are supported.");
  }
  const THREE = await import("three");
  const { STLLoader } = await import("three/examples/jsm/loaders/STLLoader.js");
  const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const geometry = new STLLoader().parse(buffer);
  try {
    const position = geometry.getAttribute("position");
    if (!position || position.count === 0) throw new Error("The STL file contains no geometry.");
    if (position.count > LIMITS.stlVertices) {
      throw new Error("STL has " + position.count + " vertices; the limit is " + LIMITS.stlVertices + ".");
    }
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    if (!box || ![box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z].every((v) => Number.isFinite(v))) {
      throw new Error("The STL file contains invalid coordinates.");
    }
    const center = new THREE.Vector3();
    box.getCenter(center);
    geometry.translate(-center.x, -center.y, -center.z);
    const size = new THREE.Vector3();
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z) || 1;

    const width = ctx.surface.clientWidth || 640;
    const height = 360;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(ctx.theme === "dark" ? 0x0d1117 : 0xffffff);
    const camera = new THREE.PerspectiveCamera(45, width / height, maxDim / 100, maxDim * 100);
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(window.devicePixelRatio || 1);
    renderer.setSize(width, height, false);
    const host = document.createElement("div");
    host.className = "md-stl";
    host.appendChild(renderer.domElement);
    ctx.surface.appendChild(host);

    const materials: Record<"solid" | "angle" | "wireframe", Material> = {
      solid: new THREE.MeshStandardMaterial({ color: 0x7aa2f7, metalness: 0.15, roughness: 0.55 }),
      angle: new THREE.MeshNormalMaterial(),
      wireframe: new THREE.MeshBasicMaterial({ color: 0x7aa2f7, wireframe: true }),
    };
    const mesh: Mesh = new THREE.Mesh(geometry, materials.solid);
    scene.add(mesh);
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
    keyLight.position.set(1, 1.4, 1);
    scene.add(keyLight);
    scene.add(new THREE.AmbientLight(0xffffff, 1.2));
    camera.position.set(maxDim * 1.2, maxDim * 0.9, maxDim * 1.5);
    camera.lookAt(0, 0, 0);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 0, 0);
    controls.update();

    let frame = 0;
    const draw = () => {
      frame = 0;
      renderer.render(scene, camera);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(draw);
    };
    controls.addEventListener("change", schedule);
    draw();

    ctx.setCapture(async () => {
      draw();
      return renderer.domElement.toDataURL("image/png");
    });

    const modes: Array<{ label: string; key: keyof typeof materials }> = [
      { label: "Solid", key: "solid" },
      { label: "Surface", key: "angle" },
      { label: "Wireframe", key: "wireframe" },
    ];
    const buttons = modes.map((mode) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = mode.label;
      button.setAttribute("aria-pressed", mode.key === "solid" ? "true" : "false");
      button.addEventListener("click", () => {
        mesh.material = materials[mode.key];
        buttons.forEach((b) => b.setAttribute("aria-pressed", b === button ? "true" : "false"));
        schedule();
      });
      ctx.toolbar.appendChild(button);
      return button;
    });

    ctx.onCleanup(() => {
      if (frame) window.cancelAnimationFrame(frame);
      controls.dispose();
      mesh.geometry.dispose();
      materials.solid.dispose();
      materials.angle.dispose();
      materials.wireframe.dispose();
      renderer.dispose();
      host.remove();
    });
    return null;
  } catch (error) {
    geometry.dispose();
    throw error;
  }
}

/* ----------------------------------------------------------------------- ABC */

interface AbcSynthController {
  load(element: HTMLElement, cursor: unknown, options?: Record<string, unknown>): void;
  setTune(tune: unknown, userAction: boolean, options?: Record<string, unknown>): Promise<unknown>;
  destroy?(): void;
}

interface AbcApi {
  renderAbc(element: HTMLElement, code: string, options?: Record<string, unknown>): unknown[];
  synth?: {
    supportsAudio?(): boolean;
    SynthController?: new () => AbcSynthController;
  };
}

async function renderAbc(ctx: RenderContext): Promise<null> {
  const mod = await import("abcjs");
  const abcjs = (mod as unknown as { default?: AbcApi }).default ?? (mod as unknown as AbcApi);
  const visual = abcjs.renderAbc(ctx.surface, ctx.source, { add_classes: true, responsive: "resize" });
  const svg = ctx.surface.querySelector("svg");
  if (svg) scrubSvgTree(svg);
  const synth = abcjs.synth;
  if (synth?.SynthController && typeof synth.supportsAudio === "function" && synth.supportsAudio()) {
    const controls = document.createElement("div");
    controls.className = "md-abc-audio";
    ctx.toolbar.appendChild(controls);
    const controller = new synth.SynthController();
    controller.load(controls, {}, {
      displayLoop: false,
      displayRestart: true,
      displayPlay: true,
      displayProgress: true,
      displayWarp: false,
    });
    controller.setTune(visual[0], false).catch(() => {
      /* audio may be rejected until a user gesture */
    });
    ctx.onCleanup(() => {
      try {
        controller.destroy?.();
      } catch {
        /* already stopped */
      }
    });
  }
  return null;
}

/* ------------------------------------------------------------------ PlantUML */

async function renderPlantuml(ctx: RenderContext): Promise<string | null> {
  let consented = false;
  try {
    consented = localStorage.getItem(LS.krokiConsent) === "1";
  } catch {
    consented = false;
  }
  if (!consented) {
    showKrokiConsent(ctx);
    return null;
  }
  return fetchPlantumlSvg(ctx.source, ctx.signal);
}

function showKrokiConsent(ctx: RenderContext): void {
  const card = document.createElement("div");
  card.className = "md-kroki-consent";
  const text = document.createElement("div");
  text.textContent = "PlantUML diagrams are rendered by kroki.io. Send this diagram's source to kroki.io?";
  const actions = document.createElement("div");
  actions.className = "md-kroki-actions";
  const allow = document.createElement("button");
  allow.type = "button";
  allow.textContent = "Allow";
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.textContent = "Cancel";
  actions.append(allow, cancel);
  card.append(text, actions);
  ctx.surface.replaceChildren(card);
  cancel.addEventListener("click", () => {
    ctx.surface.replaceChildren(statusNode("PlantUML rendering cancelled."));
  });
  allow.addEventListener("click", () => {
    try {
      localStorage.setItem(LS.krokiConsent, "1");
    } catch {
      /* storage unavailable */
    }
    ctx.surface.replaceChildren(statusNode("Rendering with kroki.io\u2026"));
    void fetchPlantumlSvg(ctx.source, ctx.signal)
      .then((svg) => {
        ctx.surface.innerHTML = sanitizeSvg(svg);
      })
      .catch((error) => {
        ctx.surface.replaceChildren(buildErrorBox("plantuml", messageOf(error), ctx.source));
      });
  });
}

async function fetchPlantumlSvg(source: string, signal: AbortSignal): Promise<string> {
  let lastError: unknown = new Error("Kroki request failed");
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 15000);
    const onAbort = () => controller.abort();
    signal.addEventListener("abort", onAbort, { once: true });
    try {
      const response = await fetch("https://kroki.io/plantuml/svg", {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: source,
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error("Kroki responded with " + response.status + " " + response.statusText + ".");
      }
      const svg = await response.text();
      if (!/<svg[\s>]/i.test(svg)) throw new Error("Kroki did not return an SVG image.");
      return svg;
    } catch (error) {
      lastError = error;
      if (signal.aborted) throw error;
    } finally {
      window.clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
    }
  }
  throw lastError;
}
