"use client";

import { useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Copy, ListTree, X } from "lucide-react";
import type { HeadingInfo, TocOptions } from "../_lib/render/render";
import { buildTocFromHeadings } from "../_lib/render/toc";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";

export interface OutlinePanelProps {
  headings: HeadingInfo[];
  markdownText: string;
  tocOptions?: Partial<TocOptions>;
  onJump: (line: number) => void;
  onClose: () => void;
  width?: number;
  onWidthChange?: (w: number) => void;
}

const DEFAULTS: TocOptions = {
  minLevel: 2,
  maxLevel: 4,
  style: "bullet",
  normalize: false,
  collapsible: false,
};

interface TreeNode extends HeadingInfo {
  children: TreeNode[];
}

function buildTree(headings: HeadingInfo[]): TreeNode[] {
  const roots: TreeNode[] = [];
  const stack: TreeNode[] = [];
  for (const heading of headings) {
    const node: TreeNode = { ...heading, children: [] };
    while (stack.length > 0 && stack[stack.length - 1].level >= node.level) {
      stack.pop();
    }
    if (stack.length === 0) {
      roots.push(node);
    } else {
      stack[stack.length - 1].children.push(node);
    }
    stack.push(node);
  }
  return roots;
}

function OutlineNode({
  node,
  depth,
  collapsed,
  onToggle,
  onJump,
}: {
  node: TreeNode;
  depth: number;
  collapsed: Set<string>;
  onToggle: (id: string) => void;
  onJump: (line: number) => void;
}) {
  const hasChildren = node.children.length > 0;
  const isCollapsed = collapsed.has(node.id);
  return (
    <li>
      <div className="flex items-center gap-1" style={{ paddingLeft: depth * 12 }}>
        {hasChildren ? (
          <button
            type="button"
            aria-label={isCollapsed ? "Expand" : "Collapse"}
            aria-expanded={!isCollapsed}
            onClick={() => onToggle(node.id)}
            className="rounded p-0.5 text-muted-foreground hover:text-foreground"
          >
            {isCollapsed ? <ChevronRight className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </button>
        ) : (
          <span className="w-4" aria-hidden="true" />
        )}
        <button
          type="button"
          onClick={() => onJump(node.line)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onJump(node.line);
            }
          }}
          className={cn(
            "min-w-0 flex-1 truncate rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted/80 hover:text-foreground",
            node.level <= 2 ? "font-medium text-foreground/90" : "text-muted-foreground"
          )}
          title={node.text}
        >
          {node.text}
        </button>
      </div>
      {hasChildren && !isCollapsed ? (
        <ul className="ml-2 border-l border-border/40">
          {node.children.map((child) => (
            <OutlineNode
              key={child.id}
              node={child}
              depth={depth + 1}
              collapsed={collapsed}
              onToggle={onToggle}
              onJump={onJump}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function OutlinePanel({
  headings,
  markdownText,
  tocOptions,
  onJump,
  onClose,
  width: controlledWidth,
  onWidthChange,
}: OutlinePanelProps) {
  const [options, setOptions] = useState<TocOptions>({ ...DEFAULTS, ...tocOptions });
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [uncontrolledWidth, setUncontrolledWidth] = useState(272);
  const width = controlledWidth ?? uncontrolledWidth;
  const setWidth = (next: number) => {
    const clamped = Math.min(400, Math.max(200, next));
    if (onWidthChange) onWidthChange(clamped);
    else setUncontrolledWidth(clamped);
  };
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null);

  const tree = useMemo(() => buildTree(headings), [headings]);

  const toggle = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const copyToc = async () => {
    const toc = buildTocFromHeadings(headings, options);
    try {
      await navigator.clipboard.writeText(toc);
      toast({ title: "Table of contents copied" });
    } catch {
      toast({ title: "Could not copy TOC", variant: "error" });
    }
  };
  void markdownText;

  return (
    <aside
      aria-label="Document outline"
      className={cn(
        "relative flex shrink-0 flex-col border-l border-border/60 bg-muted/20 dark:bg-card/30",
        "max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-50 max-md:max-h-[70dvh] max-md:w-full! max-md:rounded-t-2xl max-md:border-t max-md:border-l-0 max-md:shadow-2xl"
      )}
      style={{ width }}
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize outline"
        tabIndex={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragRef.current = { startX: e.clientX, startWidth: width };
        }}
        onPointerMove={(e) => {
          if (!dragRef.current) return;
          setWidth(dragRef.current.startWidth + (dragRef.current.startX - e.clientX));
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") setWidth(width + 16);
          if (event.key === "ArrowRight") setWidth(width - 16);
        }}
        onDoubleClick={() => setWidth(272)}
        className="group absolute inset-y-0 -left-1 z-20 hidden w-2 cursor-col-resize md:block"
      >
        <div className="mx-auto h-full w-px bg-transparent transition-colors group-hover:bg-[#c5030c]/50" />
      </div>
      <div className="flex h-10 shrink-0 items-center gap-1.5 border-b border-border/60 px-3">
        <ListTree className="size-4 text-muted-foreground" aria-hidden="true" />
        <span className="text-xs font-semibold">Outline</span>
        <span className="rounded-full bg-muted/80 px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
          {headings.length}
        </span>
        <span className="ml-auto" />
        <Popover>
          <PopoverTrigger
            render={
              <Button type="button" variant="ghost" size="icon-sm" aria-label="TOC settings">
                <span className="text-xs">TOC</span>
              </Button>
            }
          />
          <PopoverContent className="w-64 space-y-3">
            <div className="flex items-center gap-2">
              <Label>Min level</Label>
              <Select
                value={String(options.minLevel)}
                onValueChange={(value) =>
                  setOptions((prev) => ({ ...prev, minLevel: Number(value) }))
                }
              >
                <SelectTrigger className="w-20">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 4, 5, 6].map((level) => (
                    <SelectItem key={level} value={String(level)}>
                      H{level}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Label>Max</Label>
              <Select
                value={String(options.maxLevel)}
                onValueChange={(value) =>
                  setOptions((prev) => ({ ...prev, maxLevel: Number(value) }))
                }
              >
                <SelectTrigger className="w-20">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 4, 5, 6].map((level) => (
                    <SelectItem key={level} value={String(level)}>
                      H{level}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Label>Style</Label>
              <Select
                value={options.style}
                onValueChange={(value) => {
                  if (value === "bullet" || value === "numbered" || value === "plain") {
                    setOptions((prev) => ({ ...prev, style: value }));
                  }
                }}
              >
                <SelectTrigger className="w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bullet">Bullet</SelectItem>
                  <SelectItem value="numbered">Numbered</SelectItem>
                  <SelectItem value="plain">Plain</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <label className="flex items-center gap-2 text-xs">
              <Switch
                checked={options.normalize}
                onCheckedChange={(checked) =>
                  setOptions((prev) => ({ ...prev, normalize: checked }))
                }
              />
              Normalize levels
            </label>
            <label className="flex items-center gap-2 text-xs">
              <Switch
                checked={options.collapsible}
                onCheckedChange={(checked) =>
                  setOptions((prev) => ({ ...prev, collapsible: checked }))
                }
              />
              Collapsible
            </label>
          </PopoverContent>
        </Popover>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Copy TOC" onClick={() => void copyToc()}>
          <Copy className="size-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Close outline"
          onClick={onClose}
        >
          <X className="size-4" />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-1.5">
        {tree.length === 0 ? (
          <div className="flex h-full min-h-40 flex-col items-center justify-center gap-2 px-4 py-8 text-center">
            <ListTree className="size-6 text-muted-foreground/50" aria-hidden="true" />
            <p className="text-xs text-muted-foreground">
              Add headings (# Title) to see the document outline
            </p>
          </div>
        ) : (
          <ul>
            {tree.map((node) => (
              <OutlineNode
                key={node.id}
                node={node}
                depth={0}
                collapsed={collapsed}
                onToggle={toggle}
                onJump={onJump}
              />
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}
