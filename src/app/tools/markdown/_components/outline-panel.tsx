"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Copy, ListTree, X } from "lucide-react";
import type { HeadingInfo, TocOptions } from "../_lib/render/render";
import { buildTocFromHeadings } from "../_lib/render/toc";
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
          className="min-w-0 flex-1 truncate rounded px-1 py-0.5 text-left text-xs hover:bg-muted"
          title={node.text}
        >
          {node.text}
        </button>
      </div>
      {hasChildren && !isCollapsed ? (
        <ul>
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
}: OutlinePanelProps) {
  const [options, setOptions] = useState<TocOptions>({ ...DEFAULTS, ...tocOptions });
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [width, setWidth] = useState(340);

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
      className="flex flex-col border-l border-border/60 bg-card/40"
      style={{ width }}
    >
      <div className="flex items-center gap-1 border-b border-border/60 px-2 py-1.5">
        <ListTree className="size-4 text-muted-foreground" aria-hidden="true" />
        <span className="text-xs font-medium">Outline</span>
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
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize outline"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") setWidth((w) => Math.max(200, w - 16));
          if (event.key === "ArrowRight") setWidth((w) => Math.min(560, w + 16));
        }}
        onDoubleClick={() => setWidth(340)}
        className="h-1 cursor-col-resize"
      />
      <div className="min-h-0 flex-1 overflow-auto p-1">
        {tree.length === 0 ? (
          <p className="px-2 py-4 text-xs text-muted-foreground">No headings</p>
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
