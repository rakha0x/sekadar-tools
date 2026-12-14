"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  type ReactNode,
} from "react";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import {
  EditorView,
  crosshairCursor,
  drawSelection,
  dropCursor,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  rectangularSelection,
  type KeyBinding,
} from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { insertNewlineContinueMarkup, markdown } from "@codemirror/lang-markdown";
import { languages } from "@codemirror/language-data";
import { HighlightStyle, indentUnit, syntaxHighlighting } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { useTheme } from "@/components/theme-provider";
import { toast } from "@/components/ui/toast";

import { findHighlightExtension } from "../_lib/editor/find-highlight";
import { setActiveView } from "../_lib/editor/bridge";
import { defaultSlashCommands, slashMenuExtension } from "../_lib/editor/slash-menu";
import {
  cmdBlockquote,
  cmdBold,
  cmdBulletList,
  cmdClear,
  cmdCodeBlock,
  cmdFind,
  cmdFindNext,
  cmdFindPrev,
  cmdInlineCode,
  cmdItalic,
  cmdLink,
  cmdNumberedList,
  cmdOutdent,
  cmdReplace,
  cmdStrike,
  cmdTab,
  headingCommand,
  insertAtCursor,
} from "../_lib/editor/commands";
import { MediaError, uploadMedia } from "../_lib/media/upload";

export interface EditorHandle {
  view: EditorView;
  focus(): void;
  getSelection(): string;
  replaceSelection(t: string): void;
  scrollTo(ratio: number): void;
}

export interface EditorProps {
  docId: string;
  initialText: string;
  readOnly: boolean;
  direction: "ltr" | "rtl";
  extensions?: Extension[];
  onChange(text: string): void;
  onScrollRatio(r: number): void;
  onCursorLine(line: number): void;
  /** Extra items appended to the editor context menu. */
  contextItems?: ReactNode;
  /** Handler for the "New file" context-menu item. */
  onNewFile?: () => void;
}

const lightHighlight = HighlightStyle.define([
  { tag: t.comment, color: "#6e7781", fontStyle: "italic" },
  { tag: [t.keyword, t.operatorKeyword, t.controlKeyword, t.moduleKeyword], color: "#cf222e" },
  { tag: [t.string, t.special(t.string), t.docString], color: "#0a3069" },
  { tag: [t.number, t.integer, t.float, t.bool, t.null, t.atom, t.unit], color: "#0550ae" },
  { tag: [t.name, t.variableName, t.propertyName, t.attributeName], color: "#24292f" },
  { tag: [t.typeName, t.className, t.namespace, t.tagName, t.labelName], color: "#953800" },
  { tag: [t.operator, t.punctuation, t.separator, t.bracket], color: "#57606a" },
  { tag: [t.heading, t.heading1, t.heading2, t.heading3, t.heading4, t.heading5, t.heading6], color: "#0550ae", fontWeight: "bold" },
  { tag: [t.link, t.url], color: "#0969da", textDecoration: "underline" },
  { tag: [t.emphasis], fontStyle: "italic" },
  { tag: [t.strong], fontWeight: "bold" },
  { tag: [t.strikethrough], textDecoration: "line-through" },
  { tag: [t.monospace], color: "#0a3069" },
  { tag: [t.quote], color: "#57606a" },
  { tag: [t.invalid], color: "#cf222e" },
]);

const darkHighlight = HighlightStyle.define([
  { tag: t.comment, color: "#8b949e", fontStyle: "italic" },
  { tag: [t.keyword, t.operatorKeyword, t.controlKeyword, t.moduleKeyword], color: "#ff7b72" },
  { tag: [t.string, t.special(t.string), t.docString], color: "#a5d6ff" },
  { tag: [t.number, t.integer, t.float, t.bool, t.null, t.atom, t.unit], color: "#79c0ff" },
  { tag: [t.name, t.variableName, t.propertyName, t.attributeName], color: "#c9d1d9" },
  { tag: [t.typeName, t.className, t.namespace, t.tagName, t.labelName], color: "#ffa657" },
  { tag: [t.operator, t.punctuation, t.separator, t.bracket], color: "#8b949e" },
  { tag: [t.heading, t.heading1, t.heading2, t.heading3, t.heading4, t.heading5, t.heading6], color: "#79c0ff", fontWeight: "bold" },
  { tag: [t.link, t.url], color: "#58a6ff", textDecoration: "underline" },
  { tag: [t.emphasis], fontStyle: "italic" },
  { tag: [t.strong], fontWeight: "bold" },
  { tag: [t.strikethrough], textDecoration: "line-through" },
  { tag: [t.monospace], color: "#a5d6ff" },
  { tag: [t.quote], color: "#8b949e" },
  { tag: [t.invalid], color: "#ff7b72" },
]);

function highlightFor(theme: "light" | "dark"): HighlightStyle {
  return theme === "dark" ? darkHighlight : lightHighlight;
}

const editorTheme = EditorView.theme({
  "&": {
    height: "100%",
    color: "var(--foreground)",
    backgroundColor: "var(--background)",
    fontSize: "0.875rem",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    fontFamily: "var(--font-mono)",
    lineHeight: "1.7",
  },
  ".cm-content": {
    caretColor: "var(--foreground)",
    paddingBlock: "20px 80px",
  },
  ".cm-line": { paddingInline: "20px 24px" },
  ".cm-gutters": {
    backgroundColor: "transparent",
    color: "var(--muted-foreground)",
    borderRight: "1px solid color-mix(in oklab, var(--border) 50%, transparent)",
    paddingLeft: "8px",
    paddingRight: "6px",
    fontSize: "0.75rem",
    fontVariantNumeric: "tabular-nums",
    userSelect: "none",
  },
  ".cm-lineNumbers .cm-gutterElement": {
    padding: "0 8px 0 4px",
    opacity: "0.65",
  },
  ".cm-activeLine": {
    backgroundColor: "color-mix(in oklab, var(--muted) 40%, transparent)",
  },
  ".cm-activeLineGutter": {
    backgroundColor: "color-mix(in oklab, var(--muted) 45%, transparent)",
    color: "var(--foreground)",
    opacity: "1",
    fontWeight: "500",
  },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection": {
    backgroundColor: "color-mix(in oklab, var(--primary) 26%, transparent)",
  },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--foreground)" },
});

const formattingKeymap: readonly KeyBinding[] = [
  { key: "Mod-b", run: cmdBold },
  { key: "Mod-i", run: cmdItalic },
  { key: "Mod-k", run: cmdLink },
  { key: "Alt-Shift-5", run: cmdStrike },
  { key: "Mod-Shift-`", run: cmdInlineCode },
  { key: "Mod-Shift-~", run: cmdInlineCode },
  { key: "Mod-\\", run: cmdClear },
  { key: "Mod-0", run: headingCommand(0) },
  { key: "Mod-1", run: headingCommand(1) },
  { key: "Mod-2", run: headingCommand(2) },
  { key: "Mod-3", run: headingCommand(3) },
  { key: "Mod-4", run: headingCommand(4) },
  { key: "Mod-5", run: headingCommand(5) },
  { key: "Mod-6", run: headingCommand(6) },
  { key: "Ctrl-Shift-k", mac: "Mod-Alt-c", run: cmdCodeBlock },
  { key: "Mod-Alt-c", run: cmdCodeBlock },
  { key: "Ctrl-Shift-q", mac: "Mod-Alt-q", run: cmdBlockquote },
  { key: "Mod-Alt-q", run: cmdBlockquote },
  { key: "Ctrl-Shift-]", mac: "Mod-Alt-o", run: cmdNumberedList },
  { key: "Mod-Alt-o", run: cmdNumberedList },
  { key: "Ctrl-Shift-[", mac: "Mod-Alt-u", run: cmdBulletList },
  { key: "Mod-Alt-u", run: cmdBulletList },
  { key: "Mod-f", run: cmdFind },
  { key: "Mod-h", run: cmdReplace },
  { key: "F3", run: cmdFindNext },
  { key: "Shift-F3", run: cmdFindPrev },
  { key: "Tab", run: cmdTab, shift: cmdOutdent },
  { key: "Enter", run: insertNewlineContinueMarkup },
];

function mediaErrorMessage(error: MediaError): string {
  switch (error.code) {
    case "consent":
      return "Media upload was declined. Enable it to insert media from this device.";
    case "too-large":
      return "That file is too large to upload.";
    case "unsupported":
      return error.message || "Media upload is not configured.";
    default:
      return "The upload could not be completed.";
  }
}

export const Editor = forwardRef<EditorHandle, EditorProps>(function Editor(
  {
    docId,
    initialText,
    readOnly,
    direction,
    extensions,
    onChange,
    onScrollRatio,
    onCursorLine,
    contextItems,
    onNewFile,
  },
  ref
) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const docIdRef = useRef(docId);
  const loadedRef = useRef<string | null>(null);
  const dirtyRef = useRef(false);
  const suppressRef = useRef(false);
  const themeRef = useRef<"light" | "dark">("light");
  const callbacksRef = useRef({ onChange, onScrollRatio, onCursorLine });
  callbacksRef.current = { onChange, onScrollRatio, onCursorLine };

  const readOnlyComp = useRef(new Compartment()).current;
  const dirComp = useRef(new Compartment()).current;
  const highlightComp = useRef(new Compartment()).current;
  const extComp = useRef(new Compartment()).current;

  const { resolvedTheme } = useTheme();
  themeRef.current = resolvedTheme;

  const insertFiles = useCallback((files: File[]) => {
    const media = files.filter(
      (file) =>
        file.type.startsWith("image/") || file.type.startsWith("video/")
    );
    if (media.length === 0) return false;
    const startDocId = docIdRef.current;
    void (async () => {
      const toastId = toast({
        title: "Uploading media…",
        variant: "progress",
        progress: 0,
      });
      try {
        let done = 0;
        for (const file of media) {
          const result = await uploadMedia(file);
          if (docIdRef.current !== startDocId) {
            toast.dismiss(toastId);
            return;
          }
          const view = viewRef.current;
          if (!view) return;
          const alt = file.name.replace(/[[\]()]/g, "").trim() || "media";
          if (result.kind === "video") {
            insertAtCursor(view, `<video controls src="${result.url}"></video>`);
          } else {
            insertAtCursor(view, `![${alt}](${result.url})`);
          }
          done += 1;
          toast.update(toastId, { progress: done / media.length });
        }
        toast.dismiss(toastId);
        toast({ title: "Media inserted", variant: "success" });
      } catch (error) {
        toast.dismiss(toastId);
        const description =
          error instanceof MediaError
            ? mediaErrorMessage(error)
            : "The upload could not be completed.";
        toast({ title: "Media upload failed", description, variant: "error" });
      }
    })();
    return true;
  }, []);

  const filesRef = useRef(insertFiles);
  filesRef.current = insertFiles;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const state = EditorState.create({
      doc: initialText,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        drawSelection(),
        dropCursor(),
        rectangularSelection(),
        crosshairCursor(),
        EditorState.allowMultipleSelections.of(true),
        indentUnit.of("  "),
        EditorView.lineWrapping,
        markdown({ codeLanguages: languages }),
        keymap.of([
          ...formattingKeymap,
          ...historyKeymap,
          ...defaultKeymap,
        ]),
        findHighlightExtension,
        slashMenuExtension({ commands: defaultSlashCommands }),
        editorTheme,
        highlightComp.of(syntaxHighlighting(highlightFor(themeRef.current))),
        readOnlyComp.of([
          EditorState.readOnly.of(readOnly),
          EditorView.editable.of(!readOnly),
        ]),
        dirComp.of(EditorView.contentAttributes.of({ dir: direction })),
        extComp.of(extensions ?? []),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            if (!suppressRef.current) {
              dirtyRef.current = true;
              callbacksRef.current.onChange(update.state.doc.toString());
            }
          }
          if (update.selectionSet || update.docChanged) {
            const head = update.state.selection.main.head;
            callbacksRef.current.onCursorLine(
              update.state.doc.lineAt(head).number
            );
          }
          if (update.focusChanged && update.view.hasFocus) {
            setActiveView(update.view);
          }
        }),
        EditorView.domEventHandlers({
          focus: (_event, view) => {
            setActiveView(view);
            return false;
          },
          mousedown: (_event, view) => {
            setActiveView(view);
            return false;
          },
          paste: (event) => {
            const files = event.clipboardData?.files;
            if (files && files.length > 0) {
              return filesRef.current(Array.from(files));
            }
            return false;
          },
          drop: (event) => {
            const files = event.dataTransfer?.files;
            if (files && files.length > 0) {
              event.preventDefault();
              return filesRef.current(Array.from(files));
            }
            return false;
          },
        }),
      ],
    });
    const view = new EditorView({ state, parent: host });
    viewRef.current = view;
    setActiveView(view);
    loadedRef.current = docId;
    docIdRef.current = docId;

    const scrollDom = view.scrollDOM;
    const onScroll = () => {
      const max = scrollDom.scrollHeight - scrollDom.clientHeight;
      callbacksRef.current.onScrollRatio(max > 0 ? scrollDom.scrollTop / max : 0);
    };
    scrollDom.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      scrollDom.removeEventListener("scroll", onScroll);
      view.destroy();
      viewRef.current = null;
      setActiveView(null);
    };
    // The view is created once; everything else reconfigures through compartments.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: readOnlyComp.reconfigure([
        EditorState.readOnly.of(readOnly),
        EditorView.editable.of(!readOnly),
      ]),
    });
  }, [readOnly, readOnlyComp]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: dirComp.reconfigure(
        EditorView.contentAttributes.of({ dir: direction })
      ),
    });
  }, [direction, dirComp]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: highlightComp.reconfigure(
        syntaxHighlighting(highlightFor(resolvedTheme))
      ),
    });
  }, [resolvedTheme, highlightComp]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({ effects: extComp.reconfigure(extensions ?? []) });
  }, [extensions, extComp]);

  useEffect(() => {
    const view = viewRef.current;
    docIdRef.current = docId;
    if (!view) return;
    if (loadedRef.current === docId) {
      if (!dirtyRef.current && view.state.doc.length === 0 && initialText) {
        suppressRef.current = true;
        view.dispatch({ changes: { from: 0, insert: initialText } });
        suppressRef.current = false;
      }
      return;
    }
    suppressRef.current = true;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: initialText },
      selection: { anchor: 0 },
    });
    suppressRef.current = false;
    loadedRef.current = docId;
    dirtyRef.current = false;
    view.scrollDOM.scrollTop = 0;
  }, [docId, initialText]);

  useImperativeHandle(
    ref,
    (): EditorHandle => ({
      get view(): EditorView {
        return viewRef.current as EditorView;
      },
      focus() {
        viewRef.current?.focus();
      },
      getSelection() {
        const view = viewRef.current;
        if (!view) return "";
        const range = view.state.selection.main;
        return view.state.sliceDoc(range.from, range.to);
      },
      replaceSelection(text: string) {
        const view = viewRef.current;
        if (!view) return;
        view.dispatch(view.state.replaceSelection(text));
        view.focus();
      },
      scrollTo(ratio: number) {
        const view = viewRef.current;
        if (!view) return;
        const dom = view.scrollDOM;
        const max = dom.scrollHeight - dom.clientHeight;
        dom.scrollTop = Math.max(0, Math.min(1, ratio)) * Math.max(0, max);
      },
    }),
    []
  );

  const runCut = () => {
    const view = viewRef.current;
    if (!view || readOnly) return;
    const range = view.state.selection.main;
    const text = view.state.sliceDoc(range.from, range.to);
    if (text) void navigator.clipboard?.writeText(text);
    view.dispatch(view.state.replaceSelection(""));
    view.focus();
  };

  const runCopy = () => {
    const view = viewRef.current;
    if (!view) return;
    const range = view.state.selection.main;
    const text = view.state.sliceDoc(range.from, range.to);
    if (text) void navigator.clipboard?.writeText(text);
  };

  const runPaste = () => {
    const view = viewRef.current;
    if (!view || readOnly) return;
    void navigator.clipboard
      ?.readText()
      .then((text) => {
        if (!text) return;
        view.dispatch(view.state.replaceSelection(text));
        view.focus();
      })
      .catch(() => undefined);
  };

  const runSelectAll = () => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({ selection: { anchor: 0, head: view.state.doc.length } });
    view.focus();
  };

  return (
    <ContextMenu>
      <ContextMenuTrigger className="block h-full min-h-0">
        <div className="h-full" ref={hostRef} data-md-editor />
      </ContextMenuTrigger>
      <ContextMenuContent className="w-56">
        {onNewFile ? (
          <>
            <ContextMenuItem onClick={onNewFile}>New file</ContextMenuItem>
            <ContextMenuSeparator />
          </>
        ) : null}
        <ContextMenuItem disabled={readOnly} onClick={runCut}>
          Cut
          <ContextMenuShortcut>⌘X</ContextMenuShortcut>
        </ContextMenuItem>
        <ContextMenuItem onClick={runCopy}>
          Copy
          <ContextMenuShortcut>⌘C</ContextMenuShortcut>
        </ContextMenuItem>
        <ContextMenuItem disabled={readOnly} onClick={runPaste}>
          Paste
          <ContextMenuShortcut>⌘V</ContextMenuShortcut>
        </ContextMenuItem>
        <ContextMenuItem onClick={runSelectAll}>
          Select all
          <ContextMenuShortcut>⌘A</ContextMenuShortcut>
        </ContextMenuItem>
        {contextItems ? (
          <>
            <ContextMenuSeparator />
            {contextItems}
          </>
        ) : null}
      </ContextMenuContent>
    </ContextMenu>
  );
});
