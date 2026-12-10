import { EditorState, type Extension } from "@codemirror/state";
import { EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { createElement, type MouseEvent as ReactMouseEvent } from "react";
import { createRoot, type Root } from "react-dom/client";

import { openEditorDialog } from "./bridge";
import {
  formatDateTime,
  insertAtCursor,
  insertCodeBlock,
  insertHorizontalRule,
  insertTerminalBlock,
  setHeading,
  toggleBlockquote,
  toggleBulletList,
  toggleNumberedList,
} from "./commands";

export interface SlashCommand {
  id: string;
  title: string;
  keywords: string;
  run: (view: EditorView) => boolean;
}

function open(name: Parameters<typeof openEditorDialog>[0]) {
  return (view: EditorView): boolean => {
    openEditorDialog(name, view);
    return true;
  };
}

function mathBlock(view: EditorView): boolean {
  const range = view.state.selection.main;
  const insert = "$$\n\n$$";
  view.dispatch({
    changes: { from: range.from, to: range.to, insert },
    selection: { anchor: range.from + 3 },
    scrollIntoView: true,
    userEvent: "input",
  });
  return true;
}

export const defaultSlashCommands: SlashCommand[] = [
  { id: "h1", title: "Heading 1", keywords: "h1 title", run: (v) => setHeading(v, 1) },
  { id: "h2", title: "Heading 2", keywords: "h2 title", run: (v) => setHeading(v, 2) },
  { id: "h3", title: "Heading 3", keywords: "h3 title", run: (v) => setHeading(v, 3) },
  { id: "h4", title: "Heading 4", keywords: "h4 title", run: (v) => setHeading(v, 4) },
  { id: "h5", title: "Heading 5", keywords: "h5 title", run: (v) => setHeading(v, 5) },
  { id: "h6", title: "Heading 6", keywords: "h6 title", run: (v) => setHeading(v, 6) },
  { id: "paragraph", title: "Paragraph", keywords: "text body plain", run: (v) => setHeading(v, 0) },
  { id: "bullet", title: "Bulleted list", keywords: "ul unordered", run: (v) => toggleBulletList(v) },
  { id: "numbered", title: "Numbered list", keywords: "ol ordered", run: (v) => toggleNumberedList(v) },
  { id: "task", title: "Task list", keywords: "todo checkbox", run: (v) => insertAtCursor(v, "- [ ] ") },
  { id: "quote", title: "Quote", keywords: "blockquote", run: (v) => toggleBlockquote(v) },
  { id: "divider", title: "Divider", keywords: "hr horizontal rule", run: (v) => insertHorizontalRule(v) },
  { id: "code", title: "Code block", keywords: "fence code", run: (v) => insertCodeBlock(v) },
  { id: "terminal", title: "Terminal block", keywords: "bash shell console", run: (v) => insertTerminalBlock(v) },
  { id: "math", title: "Math block", keywords: "latex formula katex", run: mathBlock },
  { id: "link", title: "Link", keywords: "url hyperlink", run: open("link") },
  { id: "reference", title: "Reference", keywords: "footnote citation", run: open("reference") },
  { id: "date", title: "Date / time", keywords: "now timestamp", run: (v) => insertAtCursor(v, formatDateTime()) },
  { id: "alert", title: "Alert", keywords: "callout note warning", run: open("alert") },
  { id: "table", title: "Table", keywords: "grid rows columns", run: open("table") },
  { id: "diagram", title: "Diagram", keywords: "mermaid plantuml graphviz d2", run: open("diagram") },
  { id: "image", title: "Image / media", keywords: "picture video gif upload", run: open("image") },
  { id: "emoji", title: "Emoji", keywords: "smiley", run: open("emoji") },
  { id: "symbols", title: "Symbols", keywords: "entities html arrows", run: open("symbols") },
];

interface SlashItemsProps {
  items: SlashCommand[];
  active: number;
  onPick: (index: number) => void;
  onHover: (index: number) => void;
}

function SlashItems({ items, active, onPick, onHover }: SlashItemsProps) {
  return createElement(
    "div",
    {
      className:
        "max-h-64 w-60 overflow-y-auto rounded-lg border border-border bg-popover p-1 text-sm text-popover-foreground shadow-md",
    },
    items.map((item, index) =>
      createElement(
        "button",
        {
          key: item.id,
          type: "button",
          className:
            "flex w-full items-center rounded-md px-2 py-1.5 text-left " +
            (index === active ? "bg-muted text-foreground" : "text-muted-foreground"),
          onMouseEnter: () => onHover(index),
          onMouseDown: (event: ReactMouseEvent) => {
            event.preventDefault();
            onPick(index);
          },
        },
        item.title
      )
    )
  );
}

function inCodeFence(state: EditorState, lineFrom: number): boolean {
  const text = state.sliceDoc(0, lineFrom);
  const fences = text.match(/(^|\n)\s*(```|~~~)/g);
  return fences ? fences.length % 2 === 1 : false;
}

class SlashMenuPlugin {
  view: EditorView;
  commands: SlashCommand[];
  open = false;
  from = 0;
  query = "";
  items: SlashCommand[] = [];
  active = 0;
  private lastQuery = "";
  private container: HTMLDivElement | null = null;
  private root: Root | null = null;

  constructor(view: EditorView, commands: SlashCommand[]) {
    this.view = view;
    this.commands = commands;
  }

  update(update: ViewUpdate) {
    if (update.docChanged || update.selectionSet || update.focusChanged) {
      this.sync();
    }
  }

  destroy() {
    this.close();
  }

  private matches(command: SlashCommand, query: string): boolean {
    if (!query) return true;
    const q = query.toLowerCase();
    return (
      command.title.toLowerCase().includes(q) ||
      command.keywords.toLowerCase().includes(q)
    );
  }

  private sync() {
    const state = this.view.state;
    if (!this.view.hasFocus) return this.close();
    const range = state.selection.main;
    if (!range.empty) return this.close();
    const pos = range.head;
    const line = state.doc.lineAt(pos);
    if (line.from === pos || line.text.charAt(0) !== "/") return this.close();
    const before = state.sliceDoc(line.from, pos);
    if (!/^\/[A-Za-z0-9_-]*$/.test(before)) return this.close();
    if (inCodeFence(state, line.from)) return this.close();

    this.from = line.from;
    this.query = before.slice(1);
    this.items = this.commands.filter((command) =>
      this.matches(command, this.query)
    );
    if (this.items.length === 0) return this.close();
    if (!this.open || this.query !== this.lastQuery) this.active = 0;
    this.lastQuery = this.query;
    this.open = true;
    this.render();
  }

  private move(delta: number) {
    if (this.items.length === 0) return;
    this.active =
      (this.active + delta + this.items.length) % this.items.length;
    this.render();
  }

  private choose(index = this.active) {
    const command = this.items[index];
    if (!command) return;
    this.active = index;
    this.close();
    command.run(this.view);
  }

  handleKey(event: KeyboardEvent): boolean {
    if (!this.open) return false;
    if (event.key === "ArrowDown") {
      this.move(1);
      return true;
    }
    if (event.key === "ArrowUp") {
      this.move(-1);
      return true;
    }
    if (event.key === "Enter") {
      this.choose();
      return true;
    }
    if (event.key === "Escape") {
      this.close();
      return true;
    }
    return false;
  }

  private render() {
    if (!this.open) return;
    const coords = this.view.coordsAtPos(this.from);
    if (!coords) return this.close();
    if (!this.container) {
      this.container = document.createElement("div");
      this.container.style.position = "fixed";
      this.container.style.zIndex = "70";
      document.body.appendChild(this.container);
      this.root = createRoot(this.container);
    }
    const width = 240;
    const below = window.innerHeight - coords.bottom;
    const flip = below < 240;
    const left = Math.max(
      8,
      Math.min(coords.left, window.innerWidth - width - 8)
    );
    this.container.style.left = `${left}px`;
    this.container.style.top = `${flip ? coords.top : coords.bottom + 4}px`;
    this.container.style.transform = flip ? "translateY(-100%)" : "none";
    this.root?.render(
      createElement(SlashItems, {
        items: this.items,
        active: this.active,
        onPick: (index: number) => this.choose(index),
        onHover: (index: number) => {
          this.active = index;
          this.render();
        },
      })
    );
  }

  close() {
    if (!this.open && !this.container) return;
    this.open = false;
    const root = this.root;
    const container = this.container;
    this.root = null;
    this.container = null;
    this.items = [];
    if (root && container) {
      setTimeout(() => {
        root.unmount();
        container.remove();
      }, 0);
    }
  }
}

export function slashMenuExtension(options: {
  commands: SlashCommand[];
}): Extension {
  return ViewPlugin.define(
    (view) => new SlashMenuPlugin(view, options.commands),
    {
      eventHandlers: {
        keydown(this: SlashMenuPlugin, event: KeyboardEvent) {
          return this.handleKey(event);
        },
        blur(this: SlashMenuPlugin) {
          this.close();
        },
      },
    }
  ).extension;
}
