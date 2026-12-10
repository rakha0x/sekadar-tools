"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import type { EditorView } from "@codemirror/view";
import { redo, undo } from "@codemirror/commands";
import {
  AlertTriangle,
  Bold,
  Bookmark,
  Calendar,
  Code,
  Eraser,
  Image as ImageIcon,
  Italic,
  Link,
  List,
  ListOrdered,
  ListTodo,
  Minus,
  Quote,
  Redo2,
  Repeat,
  Search,
  Smile,
  Strikethrough,
  Table,
  Terminal,
  Undo2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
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
}

export function EditorToolbar({
  view,
  readOnly = false,
  className,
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
          "flex items-center gap-0.5 overflow-x-auto border-b border-border/60 bg-card/60 px-1.5 py-1 " +
          (className ?? "")
        }
        role="toolbar"
        aria-label="Formatting"
      >
        <ToolbarButton label="Undo" shortcut="⌘Z" disabled={readOnly} onClick={run(undo)}>
          <Undo2 />
        </ToolbarButton>
        <ToolbarButton label="Redo" shortcut="⇧⌘Z" disabled={readOnly} onClick={run(redo)}>
          <Redo2 />
        </ToolbarButton>

        <Separator orientation="vertical" className="mx-1 h-5" />

        <select
          aria-label="Heading level"
          disabled={readOnly || !target}
          defaultValue="0"
          onChange={(event) => {
            if (target) setHeading(target, Number(event.target.value));
          }}
          className="h-7 rounded-md border border-input bg-transparent px-1.5 text-xs text-foreground outline-none focus-visible:border-ring disabled:opacity-50"
        >
          <option value="0">Paragraph</option>
          <option value="1">Heading 1</option>
          <option value="2">Heading 2</option>
          <option value="3">Heading 3</option>
          <option value="4">Heading 4</option>
          <option value="5">Heading 5</option>
          <option value="6">Heading 6</option>
        </select>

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
        <ToolbarButton label="Clear formatting" shortcut="⌘\\" disabled={readOnly} onClick={run(cmdClear)}>
          <Eraser />
        </ToolbarButton>

        <Separator orientation="vertical" className="mx-1 h-5" />

        <ToolbarButton label="Link" shortcut="⌘K" disabled={readOnly} onClick={run(cmdLink)}>
          <Link />
        </ToolbarButton>
        <ToolbarButton label="Image / media" disabled={readOnly} onClick={run(cmdImage)}>
          <ImageIcon />
        </ToolbarButton>
        <ToolbarButton label="Table" disabled={readOnly} onClick={run(cmdTable)}>
          <Table />
        </ToolbarButton>
        <ToolbarButton label="Reference" disabled={readOnly} onClick={run(cmdReference)}>
          <Bookmark />
        </ToolbarButton>
        <ToolbarButton label="Alert" disabled={readOnly} onClick={run(cmdAlert)}>
          <AlertTriangle />
        </ToolbarButton>
        <ToolbarButton label="Symbols" disabled={readOnly} onClick={run(cmdSymbols)}>
          <span className="text-sm leading-none">&amp;</span>
        </ToolbarButton>
        <ToolbarButton label="Emoji" disabled={readOnly} onClick={run(cmdEmoji)}>
          <Smile />
        </ToolbarButton>
        <ToolbarButton label="Date / time" disabled={readOnly} onClick={run(insertDateTime)}>
          <Calendar />
        </ToolbarButton>

        <Separator orientation="vertical" className="mx-1 h-5" />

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
          <Code />
        </ToolbarButton>
        <ToolbarButton label="Terminal block" disabled={readOnly} onClick={run(cmdTerminalBlock)}>
          <Terminal />
        </ToolbarButton>
        <ToolbarButton label="Divider" disabled={readOnly} onClick={run(insertHorizontalRule)}>
          <Minus />
        </ToolbarButton>

        <Separator orientation="vertical" className="mx-1 h-5" />

        <ToolbarButton label="Find" shortcut="⌘F" onClick={run(cmdFind)}>
          <Search />
        </ToolbarButton>
        <ToolbarButton label="Replace" shortcut="⌘H" onClick={run(cmdReplace)}>
          <Repeat />
        </ToolbarButton>
      </div>
    </TooltipProvider>
  );
}
