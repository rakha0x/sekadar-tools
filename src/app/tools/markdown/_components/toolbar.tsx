"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import type { EditorView } from "@codemirror/view";
import { redo, undo } from "@codemirror/commands";
import {
  AlertTriangle,
  Bold,
  Bookmark,
  Calendar,
  ChevronDown,
  Code,
  Eraser,
  FileCode2,
  Image as ImageIcon,
  Italic,
  Link,
  List,
  ListOrdered,
  ListTodo,
  Minus,
  Plus,
  Quote,
  Redo2,
  Repeat,
  Search,
  Shapes,
  Smile,
  Strikethrough,
  Table,
  Terminal,
  Undo2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { getActiveView, subscribeActiveView } from "../_lib/editor/bridge";
import {
  cmdAlert,
  cmdBold,
  cmdBulletList,
  cmdClear,
  cmdCodeBlock,
  cmdEmoji,
  cmdFind,
  cmdImage,
  cmdInlineCode,
  cmdItalic,
  cmdLink,
  cmdNumberedList,
  cmdReference,
  cmdReplace,
  cmdStrike,
  cmdSymbols,
  cmdTable,
  cmdTerminalBlock,
  insertAtCursor,
  insertDateTime,
  insertHorizontalRule,
  setHeading,
  toggleBlockquote,
} from "../_lib/editor/commands";

function useActiveView(): EditorView | null {
  return useSyncExternalStore(
    subscribeActiveView,
    getActiveView,
    () => null
  );
}

interface ToolbarButtonProps {
  label: string;
  shortcut?: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}

function ToolbarButton({
  label,
  shortcut,
  onClick,
  disabled,
  children,
}: ToolbarButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            disabled={disabled}
            onClick={onClick}
          >
            {children}
          </Button>
        }
      />
      <TooltipContent>
        <span>{label}</span>
        {shortcut ? (
          <kbd className="rounded bg-background/20 px-1 py-0.5 text-[10px]">
            {shortcut}
          </kbd>
        ) : null}
      </TooltipContent>
    </Tooltip>
  );
}

export interface EditorToolbarProps {
  view?: EditorView | null;
  readOnly?: boolean;
  className?: string;
  onInsertDiagram?: () => void;
}

const HEADING_OPTIONS = [
  { level: 0, label: "Paragraph", shortcut: "⌘0", className: "text-sm font-normal" },
  { level: 1, label: "Heading 1", shortcut: "⌘1", className: "text-base font-bold" },
  { level: 2, label: "Heading 2", shortcut: "⌘2", className: "text-sm font-semibold" },
  { level: 3, label: "Heading 3", shortcut: "⌘3", className: "text-sm font-medium" },
  { level: 4, label: "Heading 4", shortcut: "⌘4", className: "text-xs font-semibold" },
  { level: 5, label: "Heading 5", shortcut: "⌘5", className: "text-xs font-medium text-muted-foreground" },
  { level: 6, label: "Heading 6", shortcut: "⌘6", className: "text-xs font-normal text-muted-foreground" },
] as const;

export function EditorToolbar({
  view,
  readOnly = false,
  className,
  onInsertDiagram,
}: EditorToolbarProps) {
  const active = useActiveView();
  const target = view ?? active;

  const run = (command: (v: EditorView) => boolean) => () => {
    if (target) command(target);
  };

  return (
    <TooltipProvider>
      <div
        className={
          "@container flex h-10 items-center justify-between gap-1 border-b border-border/60 bg-card/50 px-2 " +
          (className ?? "")
        }
        role="toolbar"
        aria-label="Formatting"
      >
        <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
          <ToolbarButton label="Undo" shortcut="⌘Z" disabled={readOnly} onClick={run(undo)}>
            <Undo2 />
          </ToolbarButton>
          <ToolbarButton label="Redo" shortcut="⇧⌘Z" disabled={readOnly} onClick={run(redo)}>
            <Redo2 />
          </ToolbarButton>

          <Separator orientation="vertical" className="mx-1 h-4 shrink-0 bg-border/70" />

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Heading level"
                  disabled={readOnly || !target}
                  className="h-7 shrink-0 gap-1 px-2 text-xs font-medium text-foreground"
                >
                  <span>Text</span>
                  <ChevronDown className="size-3 opacity-60" />
                </Button>
              }
            />
            <DropdownMenuContent align="start" className="w-44">
              {HEADING_OPTIONS.map((item) => (
                <DropdownMenuItem
                  key={item.level}
                  onClick={() => {
                    if (target) setHeading(target, item.level);
                  }}
                  className="flex items-center justify-between"
                >
                  <span className={item.className}>{item.label}</span>
                  <DropdownMenuShortcut>{item.shortcut}</DropdownMenuShortcut>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={run(cmdClear)} className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <Eraser className="size-3.5" />
                  <span>Clear formatting</span>
                </span>
                <DropdownMenuShortcut>⌘\</DropdownMenuShortcut>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <ToolbarButton label="Bold" shortcut="⌘B" disabled={readOnly} onClick={run(cmdBold)}>
            <Bold />
          </ToolbarButton>
          <ToolbarButton label="Italic" shortcut="⌘I" disabled={readOnly} onClick={run(cmdItalic)}>
            <Italic />
          </ToolbarButton>
          <ToolbarButton label="Strikethrough" shortcut="⌥⇧5" disabled={readOnly} onClick={run(cmdStrike)}>
            <Strikethrough />
          </ToolbarButton>
          <ToolbarButton label="Inline code" shortcut="⌘⇧`" disabled={readOnly} onClick={run(cmdInlineCode)}>
            <Code />
          </ToolbarButton>

          <Separator orientation="vertical" className="mx-1 h-4 shrink-0 bg-border/70" />

          <ToolbarButton label="Bulleted list" disabled={readOnly} onClick={run(cmdBulletList)}>
            <List />
          </ToolbarButton>
          <ToolbarButton label="Numbered list" disabled={readOnly} onClick={run(cmdNumberedList)}>
            <ListOrdered />
          </ToolbarButton>
          <ToolbarButton
            label="Task list"
            disabled={readOnly}
            onClick={run((v) => insertAtCursor(v, "- [ ] "))}
          >
            <ListTodo />
          </ToolbarButton>
          <ToolbarButton label="Quote" disabled={readOnly} onClick={run(toggleBlockquote)}>
            <Quote />
          </ToolbarButton>
          <ToolbarButton label="Code block" disabled={readOnly} onClick={run(cmdCodeBlock)}>
            <FileCode2 />
          </ToolbarButton>

          <Separator orientation="vertical" className="mx-1 h-4 shrink-0 bg-border/70" />

          <ToolbarButton label="Link" shortcut="⌘K" disabled={readOnly} onClick={run(cmdLink)}>
            <Link />
          </ToolbarButton>

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Insert"
                  disabled={readOnly}
                  className="h-7 shrink-0 gap-1 px-2 text-xs font-medium text-foreground"
                >
                  <Plus className="size-3.5" />
                  <span className="hidden @[530px]:inline">Insert</span>
                  <ChevronDown className="size-3 opacity-60" />
                </Button>
              }
            />
            <DropdownMenuContent align="start" className="w-48">
              <DropdownMenuItem onClick={run(cmdImage)}>
                <ImageIcon className="size-3.5" />
                <span>Image / media</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={run(cmdTable)}>
                <Table className="size-3.5" />
                <span>Table</span>
              </DropdownMenuItem>
              {onInsertDiagram ? (
                <DropdownMenuItem onClick={onInsertDiagram}>
                  <Shapes className="size-3.5" />
                  <span>Diagram</span>
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={run(cmdTerminalBlock)}>
                <Terminal className="size-3.5" />
                <span>Terminal block</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={run(insertHorizontalRule)}>
                <Minus className="size-3.5" />
                <span>Divider</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={run(cmdAlert)}>
                <AlertTriangle className="size-3.5" />
                <span>Alert callout</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={run(cmdReference)}>
                <Bookmark className="size-3.5" />
                <span>Reference link</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={run(cmdSymbols)}>
                <span className="inline-flex size-3.5 items-center justify-center text-xs font-medium">&amp;</span>
                <span>Symbols</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={run(cmdEmoji)}>
                <Smile className="size-3.5" />
                <span>Emoji</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={run(insertDateTime)}>
                <Calendar className="size-3.5" />
                <span>Date / time</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="flex shrink-0 items-center gap-0.5 border-l border-border/50 pl-1.5">
          <ToolbarButton label="Find" shortcut="⌘F" onClick={run(cmdFind)}>
            <Search />
          </ToolbarButton>
          <ToolbarButton label="Replace" shortcut="⌘H" onClick={run(cmdReplace)}>
            <Repeat />
          </ToolbarButton>
        </div>
      </div>
    </TooltipProvider>
  );
}
