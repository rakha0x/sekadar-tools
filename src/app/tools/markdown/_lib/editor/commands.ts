import { EditorSelection } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { indentLess, indentMore } from "@codemirror/commands";
import { openEditorDialog, requestFind } from "./bridge";

export type EditorCommand = (view: EditorView) => boolean;

export type AlertType = "NOTE" | "TIP" | "IMPORTANT" | "WARNING" | "CAUTION";

export type CaseTransform = "title" | "upper" | "lower";
export type Alignment = "left" | "center" | "right";

/* ------------------------------------------------------------------ helpers */

function selectedLines(view: EditorView): string[] {
  const { state } = view;
  const sel = state.selection.main;
  const start = state.doc.lineAt(sel.from).number;
  const end = state.doc.lineAt(sel.to).number;
  const lines: string[] = [];
  for (let n = start; n <= end; n++) lines.push(state.doc.line(n).text);
  return lines;
}

function mapSelectedLines(
  view: EditorView,
  transform: (line: string, index: number, count: number) => string
): boolean {
  const { state } = view;
  const sel = state.selection.main;
  const start = state.doc.lineAt(sel.from).number;
  const end = state.doc.lineAt(sel.to).number;
  const count = end - start + 1;
  const changes: { from: number; to: number; insert: string }[] = [];
  for (let i = 0; i < count; i++) {
    const line = state.doc.line(start + i);
    const next = transform(line.text, i, count);
    if (next !== line.text) {
      changes.push({ from: line.from, to: line.to, insert: next });
    }
  }
  if (changes.length === 0) return true;
  view.dispatch({ changes, userEvent: "input", scrollIntoView: true });
  return true;
}

export function insertAtCursor(
  view: EditorView,
  text: string,
  cursorOffset?: number
): boolean {
  const sel = view.state.selection.main;
  const cursor = sel.from + (cursorOffset ?? text.length);
  view.dispatch({
    changes: { from: sel.from, to: sel.to, insert: text },
    selection: EditorSelection.cursor(cursor),
    scrollIntoView: true,
    userEvent: "input",
  });
  return true;
}

/* ------------------------------------------------------------------ inline */

export function toggleWrap(
  view: EditorView,
  open: string,
  close: string = open
): boolean {
  const { state } = view;
  const spec = state.changeByRange((range) => {
    const selected = state.sliceDoc(range.from, range.to);
    const outerFrom = range.from - open.length;
    const outerTo = range.to + close.length;
    const before =
      outerFrom >= 0 ? state.sliceDoc(outerFrom, range.from) : "";
    const after =
      outerTo <= state.doc.length ? state.sliceDoc(range.to, outerTo) : "";
    if (before === open && after === close) {
      const inner = state.sliceDoc(range.from, range.to);
      return {
        changes: [
          { from: outerFrom, to: range.from },
          { from: range.to, to: outerTo },
        ],
        range: EditorSelection.range(outerFrom, outerFrom + inner.length),
      };
    }
    if (
      selected.length >= open.length + close.length &&
      selected.startsWith(open) &&
      selected.endsWith(close)
    ) {
      const inner = selected.slice(open.length, selected.length - close.length);
      return {
        changes: { from: range.from, to: range.to, insert: inner },
        range: EditorSelection.range(range.from, range.from + inner.length),
      };
    }
    if (selected.length === 0) {
      return {
        changes: { from: range.from, insert: open + close },
        range: EditorSelection.cursor(range.from + open.length),
      };
    }
    return {
      changes: { from: range.from, to: range.to, insert: open + selected + close },
      range: EditorSelection.range(
        range.from + open.length,
        range.from + open.length + selected.length
      ),
    };
  });
  view.dispatch(spec);
  return true;
}

export const cmdBold: EditorCommand = (view) => toggleWrap(view, "**");
export const cmdItalic: EditorCommand = (view) => toggleWrap(view, "*");
export const cmdStrike: EditorCommand = (view) => toggleWrap(view, "~~");
export const cmdInlineCode: EditorCommand = (view) => toggleWrap(view, "`");

/* ----------------------------------------------------------------- headings */

export function setHeading(view: EditorView, level: number): boolean {
  const clamped = Math.max(0, Math.min(6, Math.floor(level)));
  return mapSelectedLines(view, (line) => {
    const body = line
      .replace(/^\s*#{1,6}\s+/, "")
      .replace(/^\s*#{1,6}\s*$/, "");
    return clamped === 0 ? body : "#".repeat(clamped) + " " + body;
  });
}

export function headingCommand(level: number): EditorCommand {
  return (view) => setHeading(view, level);
}

/* --------------------------------------------------------------- blockquotes */

export function toggleBlockquote(view: EditorView): boolean {
  const lines = selectedLines(view);
  const quoted = lines
    .filter((line) => line.trim() !== "")
    .every((line) => /^\s*>\s?/.test(line));
  return mapSelectedLines(view, (line) => {
    if (line.trim() === "") return quoted ? line.replace(/^\s*>\s?/, "") : ">";
    return quoted
      ? line.replace(/^(\s*)>\s?/, "$1")
      : "> " + line;
  });
}

/* -------------------------------------------------------------------- lists */

const BULLET_RE = /^(\s*)([-*+])\s+(.*)$/;
const ORDERED_RE = /^(\s*)(\d+)\.\s+(.*)$/;

export function toggleBulletList(view: EditorView): boolean {
  const lines = selectedLines(view).filter((line) => line.trim() !== "");
  const all = lines.length > 0 && lines.every((line) => BULLET_RE.test(line));
  return mapSelectedLines(view, (line) => {
    if (line.trim() === "") return line;
    if (all) return line.replace(/^(\s*)([-*+])\s+/, "$1");
    return line.replace(/^(\s*)(?:(\d+)\.|([-*+]))\s+/, "$1- ");
  });
}

export function toggleNumberedList(view: EditorView): boolean {
  const lines = selectedLines(view).filter((line) => line.trim() !== "");
  const all = lines.length > 0 && lines.every((line) => ORDERED_RE.test(line));
  let counter = 0;
  return mapSelectedLines(view, (line) => {
    if (line.trim() === "") return line;
    if (all) return line.replace(/^(\s*)(\d+)\.\s+/, "$1");
    counter += 1;
    return line.replace(/^(\s*)(?:(\d+)\.|([-*+]))\s+/, `$1${counter}. `);
  });
}

/* -------------------------------------------------------------- code blocks */

function wrapFence(view: EditorView, fence: string, language: string): boolean {
  const sel = view.state.selection.main;
  const text = view.state.sliceDoc(sel.from, sel.to);
  const open = language ? `${fence}${language}
` : `${fence}
`;
  const insert = text
    ? `${open}${text}
${fence}`
    : `${open}
${fence}`;
  const cursor = text ? sel.from + insert.length : sel.from + open.length;
  view.dispatch({
    changes: { from: sel.from, to: sel.to, insert },
    selection: EditorSelection.cursor(cursor),
    scrollIntoView: true,
    userEvent: "input",
  });
  return true;
}

export function insertCodeBlock(view: EditorView): boolean {
  return wrapFence(view, "```", "");
}

export function insertTerminalBlock(view: EditorView): boolean {
  const sel = view.state.selection.main;
  const text = view.state.sliceDoc(sel.from, sel.to);
  const lines = text ? text.split("\n") : [];
  const body = lines.length > 0 ? lines.map((line) => `$ ${line}`).join("\n") : "$ ";
  const insert = "```bash\n" + body + "\n```";
  view.dispatch({
    changes: { from: sel.from, to: sel.to, insert },
    selection: EditorSelection.cursor(sel.from + insert.length),
    scrollIntoView: true,
    userEvent: "input",
  });
  return true;
}

export function insertHorizontalRule(view: EditorView): boolean {
  const sel = view.state.selection.main;
  const line = view.state.doc.lineAt(sel.from);
  const prefix = line.from === 0 ? "" : "\n";
  return insertAtCursor(view, `${prefix}---\n`);
}

/* ---------------------------------------------------------------- alignment */

export function alignSelection(view: EditorView, align: Alignment): boolean {
  const sel = view.state.selection.main;
  const text =
    view.state.sliceDoc(sel.from, sel.to) ||
    view.state.doc.lineAt(sel.from).text;
  if (!text) return true;
  const block = `<div align="${align}">\n${text}\n</div>`;
  const from = sel.empty ? view.state.doc.lineAt(sel.from).from : sel.from;
  const to = sel.empty ? view.state.doc.lineAt(sel.from).to : sel.to;
  view.dispatch({
    changes: { from, to, insert: block },
    selection: EditorSelection.range(from, from + block.length),
    scrollIntoView: true,
    userEvent: "input",
  });
  return true;
}

/* --------------------------------------------------------------- text tools */

export function transformCase(view: EditorView, mode: CaseTransform): boolean {
  const sel = view.state.selection.main;
  if (sel.empty) return true;
  const text = view.state.sliceDoc(sel.from, sel.to);
  let next = text;
  if (mode === "upper") next = text.toUpperCase();
  else if (mode === "lower") next = text.toLowerCase();
  else
    next = text.replace(/\w\S*/g, (word) =>
      word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    );
  view.dispatch({
    changes: { from: sel.from, to: sel.to, insert: next },
    selection: EditorSelection.range(sel.from, sel.from + next.length),
    userEvent: "input",
  });
  return true;
}

export function clearFormatting(view: EditorView): boolean {
  const state = view.state;
  const sel = state.selection.main;
  const strip = (value: string): string =>
    value
      .replace(/^\s*#{1,6}\s+/gm, "")
      .replace(/^(\s*)>\s?/gm, "$1")
      .replace(/^(\s*)(?:(\d+)\.|([-*+]))\s+/gm, "$1")
      .replace(/(\*\*|__)(.*?)\1/g, "$2")
      .replace(/(\*|_)(.*?)\1/g, "$2")
      .replace(/~~(.*?)~~/g, "$1")
      .replace(/`([^`]*)`/g, "$1")
      .replace(/==(.*?)==/g, "$1");

  if (sel.empty) {
    const line = state.doc.lineAt(sel.from);
    const next = strip(line.text);
    if (next !== line.text) {
      view.dispatch({
        changes: { from: line.from, to: line.to, insert: next },
        userEvent: "input",
      });
    }
    return true;
  }
  const text = state.sliceDoc(sel.from, sel.to);
  const next = strip(text);
  view.dispatch({
    changes: { from: sel.from, to: sel.to, insert: next },
    selection: EditorSelection.range(sel.from, sel.from + next.length),
    userEvent: "input",
  });
  return true;
}

export function formatDateTime(date: Date = new Date()): string {
  return date.toLocaleString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function insertDateTime(view: EditorView): boolean {
  return insertAtCursor(view, formatDateTime());
}

/* -------------------------------------------------------------- insertions */

export function insertLink(view: EditorView, text: string, url: string): boolean {
  const label = text || url;
  const md = `[${label}](${url})`;
  const sel = view.state.selection.main;
  if (!sel.empty && !text) {
    const selected = view.state.sliceDoc(sel.from, sel.to);
    return insertAtCursor(view, `[${selected}](${url})`);
  }
  return insertAtCursor(view, md);
}

export function insertImage(view: EditorView, alt: string, url: string): boolean {
  return insertAtCursor(view, `![${alt}](${url})`);
}

export function insertVideo(view: EditorView, url: string): boolean {
  return insertAtCursor(view, `<video controls src="${url}"></video>`);
}

export function tableMarkdown(cols: number, rows: number): string {
  const c = Math.max(1, Math.min(20, Math.floor(cols)));
  const r = Math.max(1, Math.min(20, Math.floor(rows)));
  const header = `| ${Array.from({ length: c }, (_, i) => `Header ${i + 1}`).join(" | ")} |`;
  const separator = `| ${Array.from({ length: c }, () => "---").join(" | ")} |`;
  const body: string[] = [];
  for (let i = 1; i < r; i++) {
    body.push(`| ${Array.from({ length: c }, () => "Cell").join(" | ")} |`);
  }
  return [header, separator, ...body].join("\n");
}

export function insertTable(view: EditorView, cols: number, rows: number): boolean {
  return insertAtCursor(view, tableMarkdown(cols, rows));
}

export function insertReference(
  view: EditorView,
  text: string,
  ref: string,
  url: string
): boolean {
  const sel = view.state.selection.main;
  const label = text || view.state.sliceDoc(sel.from, sel.to) || ref;
  const inline = `[${label}][${ref}]`;
  const docLen = view.state.doc.length;
  const definition = `\n\n[${ref}]: ${url}\n`;
  view.dispatch({
    changes: [
      { from: sel.from, to: sel.to, insert: inline },
      { from: docLen, insert: definition },
    ],
    selection: EditorSelection.cursor(sel.from + inline.length),
    scrollIntoView: true,
    userEvent: "input",
  });
  return true;
}

export function insertAlert(
  view: EditorView,
  type: AlertType,
  text: string
): boolean {
  const body = (text || "").split("\n");
  const insert = `> [!NOTE]`.replace("NOTE", type) + "\n" + body.map((line) => `> ${line}`).join("\n");
  return insertAtCursor(view, insert);
}

export function insertSymbol(view: EditorView, symbol: string): boolean {
  return insertAtCursor(view, symbol);
}

export function insertEmoji(view: EditorView, emoji: string): boolean {
  return insertAtCursor(view, emoji);
}

/* ----------------------------------------------------------------- commands */

export const cmdClear: EditorCommand = (view) => clearFormatting(view);
export const cmdCodeBlock: EditorCommand = (view) => insertCodeBlock(view);
export const cmdTerminalBlock: EditorCommand = (view) => insertTerminalBlock(view);
export const cmdBlockquote: EditorCommand = (view) => toggleBlockquote(view);
export const cmdBulletList: EditorCommand = (view) => toggleBulletList(view);
export const cmdNumberedList: EditorCommand = (view) => toggleNumberedList(view);
export const cmdHorizontalRule: EditorCommand = (view) =>
  insertHorizontalRule(view);
export const cmdDateTime: EditorCommand = (view) => insertDateTime(view);

export const cmdLink: EditorCommand = (view) => {
  openEditorDialog("link", view);
  return true;
};
export const cmdImage: EditorCommand = (view) => {
  openEditorDialog("image", view);
  return true;
};
export const cmdTable: EditorCommand = (view) => {
  openEditorDialog("table", view);
  return true;
};
export const cmdReference: EditorCommand = (view) => {
  openEditorDialog("reference", view);
  return true;
};
export const cmdAlert: EditorCommand = (view) => {
  openEditorDialog("alert", view);
  return true;
};
export const cmdSymbols: EditorCommand = (view) => {
  openEditorDialog("symbols", view);
  return true;
};
export const cmdEmoji: EditorCommand = (view) => {
  openEditorDialog("emoji", view);
  return true;
};
export const cmdDiagram: EditorCommand = (view) => {
  openEditorDialog("diagram", view);
  return true;
};

export const cmdFind: EditorCommand = (view) => {
  requestFind(false, view);
  return true;
};
export const cmdReplace: EditorCommand = (view) => {
  requestFind(true, view);
  return true;
};
export const cmdFindNext: EditorCommand = () => {
  requestFind(false, undefined, "next");
  return true;
};
export const cmdFindPrev: EditorCommand = () => {
  requestFind(false, undefined, "prev");
  return true;
};

/* --------------------------------------------------------------- editor tabs */

export const cmdTab: EditorCommand = (view) => {
  if (view.state.selection.ranges.some((range) => !range.empty)) {
    return indentMore(view);
  }
  view.dispatch(view.state.replaceSelection("  "));
  return true;
};

export const cmdOutdent: EditorCommand = (view) => indentLess(view);
