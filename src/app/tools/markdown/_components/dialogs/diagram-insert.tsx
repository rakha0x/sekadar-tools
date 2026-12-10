"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTheme } from "@/components/theme-provider";
import {
  DIAGRAM_GROUPS,
  DIAGRAM_TEMPLATES,
  GROUP_FENCE,
  type DiagramTemplate,
} from "../../_lib/diagrams/templates";
import { enhancePreview } from "../../_lib/diagrams/enhance";
import { hashString, serializeSvg } from "../../_lib/diagrams/util";
import { DEFAULT_VISUAL_SETTINGS, type VisualSettings } from "../../_lib/types";
import { createDiagramShell } from "../diagram-shell";

export interface DiagramInsertDialogProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  onInsert(code: string): void;
  visual?: VisualSettings;
}

const PREVIEW_CACHE = "diagram-previews";

async function openPreviewCache(): Promise<Cache | null> {
  try {
    if (typeof caches === "undefined") return null;
    return await caches.open(PREVIEW_CACHE);
  } catch {
    return null;
  }
}

async function renderPreview(
  host: HTMLElement,
  fence: string,
  source: string,
  visual: VisualSettings,
  theme: "light" | "dark",
  signal: AbortSignal
): Promise<void> {
  if (!source.trim()) {
    host.replaceChildren();
    return;
  }
  const key =
    "/" +
    PREVIEW_CACHE +
    "/" +
    fence +
    "-" +
    hashString(source) +
    "-" +
    theme +
    "-" +
    visual.mermaidTheme +
    "-" +
    visual.mermaidStyle;
  const cache = await openPreviewCache();
  const hit = cache ? await cache.match(key) : undefined;
  if (hit) {
    const shell = createDiagramShell({ fence, source, theme, signal });
    shell.surface.innerHTML = await hit.text();
    host.replaceChildren(shell.element);
    return;
  }
  const pre = document.createElement("pre");
  const code = document.createElement("code");
  code.className = "language-" + fence;
  code.textContent = source;
  pre.appendChild(code);
  host.replaceChildren(pre);
  await enhancePreview(host, visual, { theme, signal });
  if (signal.aborted) return;
  const svg = host.querySelector(".md-diagram svg");
  if (svg && cache) {
    try {
      await cache.put(
        key,
        new Response(serializeSvg(svg as SVGSVGElement), {
          headers: { "content-type": "image/svg+xml" },
        })
      );
    } catch {
      /* opaque or quota errors are non-fatal */
    }
  }
}

export function DiagramInsertDialog({
  open,
  onOpenChange,
  onInsert,
  visual = DEFAULT_VISUAL_SETTINGS,
}: DiagramInsertDialogProps) {
  const { resolvedTheme } = useTheme();
  const [query, setQuery] = useState("");
  const [source, setSource] = useState(DIAGRAM_TEMPLATES[0]?.code ?? "");
  const [selectedId, setSelectedId] = useState(DIAGRAM_TEMPLATES[0]?.id ?? "");
  const hostRef = useRef<HTMLDivElement | null>(null);

  const fence = useMemo(() => {
    const template = DIAGRAM_TEMPLATES.find((item) => item.id === selectedId);
    return template ? GROUP_FENCE[template.group] : GROUP_FENCE[DIAGRAM_GROUPS[0]];
  }, [selectedId]);

  const sections = useMemo(() => {
    const term = query.trim().toLowerCase();
    const match = (template: DiagramTemplate) =>
      !term ||
      template.title.toLowerCase().includes(term) ||
      template.group.toLowerCase().includes(term) ||
      template.code.toLowerCase().includes(term);
    const result = DIAGRAM_GROUPS.map((group) => ({
      group,
      items: DIAGRAM_TEMPLATES.filter((template) => template.group === group && match(template)),
    }));
    return term ? result.filter((section) => section.items.length > 0) : result;
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const host = hostRef.current;
    if (!host) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void renderPreview(host, fence, source, visual, resolvedTheme, controller.signal);
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
      host.replaceChildren();
    };
  }, [open, fence, source, visual, resolvedTheme]);

  const chooseTemplate = (template: DiagramTemplate): void => {
    setSelectedId(template.id);
    setSource(template.code);
  };

  const insert = (): void => {
    onInsert("```" + fence + "\n" + source + "\n```");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[86vh] w-full flex-col gap-3 sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Insert diagram</DialogTitle>
          <DialogDescription>
            Pick a template, edit the source, then insert it at the cursor.
          </DialogDescription>
        </DialogHeader>
        <div className="grid min-h-0 flex-1 gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div className="flex min-h-0 flex-col gap-2">
            <label className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2 size-3.5 text-muted-foreground" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search templates"
                aria-label="Search diagram templates"
                className="h-8 w-full rounded-lg border border-border bg-background pr-2 pl-7 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              />
            </label>
            <div className="min-h-[220px] flex-1 overflow-y-auto rounded-lg border border-border/60 p-1">
              {sections.length === 0 && (
                <p className="p-3 text-xs text-muted-foreground">No templates found.</p>
              )}
              {sections.map((section) => (
                <div key={section.group} className="mb-1">
                  <div className="px-2 py-1 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                    {section.group}
                  </div>
                  {section.items.map((template) => (
                    <button
                      key={template.id}
                      type="button"
                      onClick={() => chooseTemplate(template)}
                      aria-pressed={template.id === selectedId}
                      className={
                        "block w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted " +
                        (template.id === selectedId ? "bg-muted text-foreground" : "text-muted-foreground")
                      }
                    >
                      {template.title}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div className="flex min-h-0 flex-col gap-2">
            <textarea
              value={source}
              onChange={(event) => setSource(event.target.value)}
              spellCheck={false}
              aria-label="Diagram source"
              className="h-40 w-full resize-y rounded-lg border border-border bg-background p-2 font-mono text-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
            <div
              ref={hostRef}
              className="min-h-[220px] flex-1 overflow-auto rounded-lg border border-border/60 bg-card p-3"
            />
          </div>
        </div>
        <div className="flex items-center justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={insert} disabled={source.trim().length === 0}>
            Insert
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
