"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { EditorView } from "@codemirror/view";
import {
  ChevronDown,
  ChevronUp,
  GripVertical,
  Pin,
  PinOff,
  Search,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

import { LIMITS } from "../_lib/constants";
import {
  FIND_EVENT,
  getActiveView,
  type FindEventDetail,
} from "../_lib/editor/bridge";
import {
  buildDiffPreview,
  findAll,
  replaceAll,
  replaceOne,
  type DiffRow,
  type FindMatch,
  type FindQuery,
  type FindScope,
} from "../_lib/editor/find-engine";
import {
  clearFindHighlights,
  setFindHighlights,
} from "../_lib/editor/find-highlight";

export interface FindPanelProps {
  view: EditorView | null;
  /** Whether the panel is pinned to a docked position. */
  docked?: boolean;
  /** Called instead of the internal docked state when provided. */
  onDockedChange?: (docked: boolean) => void;
}

const PANEL_WIDTH = 340;

const SCOPES: { value: FindScope; label: string }[] = [
  { value: "all", label: "Entire document" },
  { value: "heading", label: "Headings" },
  { value: "code", label: "Code blocks" },
  { value: "mermaid", label: "Mermaid blocks" },
  { value: "math", label: "Math" },
];
const SCOPE_ITEMS = SCOPES.map((scope) => ({ label: scope.label, value: scope.value }));

const findHistory: string[] = [];
const replaceHistory: string[] = [];

function pushHistory(store: string[], value: string): void {
  if (!value) return;
  const index = store.indexOf(value);
  if (index >= 0) store.splice(index, 1);
  store.unshift(value);
  if (store.length > LIMITS.findHistory) store.length = LIMITS.findHistory;
}

function stepHistory(
  store: string[],
  indexRef: { current: number },
  setValue: (value: string) => void,
  dir: -1 | 1,
): void {
  if (store.length === 0) return;
  let index = indexRef.current;
  index = dir === -1 ? Math.min(index + 1, store.length - 1) : index - 1;
  indexRef.current = index;
  setValue(index < 0 ? "" : store[index]);
}

interface ToggleProps {
  active: boolean;
  label: string;
  title: string;
  onClick: () => void;
}

function Toggle({ active, label, title, onClick }: ToggleProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      title={title}
      onClick={onClick}
      className={
        "rounded-md border px-1.5 py-0.5 text-[11px] font-medium transition-colors " +
        (active
          ? "border-primary/30 bg-primary/12 text-foreground"
          : "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground")
      }
    >
      {label}
    </button>
  );
}

export function FindPanel({ view, docked, onDockedChange }: FindPanelProps) {
  const [open, setOpen] = useState(false);
  const [replaceMode, setReplaceMode] = useState(false);
  const [target, setTarget] = useState<EditorView | null>(null);
  const [find, setFind] = useState("");
  const [replace, setReplace] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [regex, setRegex] = useState(false);
  const [findInSelection, setFindInSelection] = useState(false);
  const [preserveCase, setPreserveCase] = useState(false);
  const [wrapAround, setWrapAround] = useState(true);
  const [selectionRange, setSelectionRange] = useState<[number, number] | null>(null);
  const [scope, setScope] = useState<FindScope>("all");
  const [advanced, setAdvanced] = useState(false);
  const [docVersion, setDocVersion] = useState(0);
  const [internalDocked, setInternalDocked] = useState(true);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [diff, setDiff] = useState<{ rows: DiffRow[]; count: number } | null>(null);

  const viewRef = useRef<EditorView | null>(null);
  const dragRef = useRef<{ dx: number; dy: number } | null>(null);
  const findIndexRef = useRef(-1);
  const replaceIndexRef = useRef(-1);

  const isDocked = docked ?? internalDocked;

  const query: FindQuery = useMemo(
    () => ({
      find,
      caseSensitive,
      wholeWord,
      regex,
      selection: findInSelection ? selectionRange : null,
      scope,
    }),
    [find, caseSensitive, wholeWord, regex, findInSelection, selectionRange, scope]
  );
  const queryRef = useRef(query);
  useEffect(() => {
    queryRef.current = query;
  }, [query]);

  const matches = useMemo<FindMatch[]>(() => {
    void docVersion;
    if (!target || !open || !find || !target.dom.isConnected) return [];
    return findAll(target.state.doc.toString(), query);
  }, [target, open, find, query, docVersion]);

  const queryKey = `${find}\0${caseSensitive}\0${wholeWord}\0${regex}\0${findInSelection}\0${selectionRange?.[0] ?? ""}:${selectionRange?.[1] ?? ""}\0${scope}`;
  const [cursorState, setCursorState] = useState<{ key: string; index: number }>({
    key: "",
    index: 0,
  });
  const current = cursorState.key === queryKey ? cursorState.index : 0;
  const setCurrent = useCallback(
    (index: number) => {
      setCursorState({ key: queryKey, index });
    },
    [queryKey]
  );

  const activeIndex = matches.length
    ? Math.min(Math.max(current, 0), matches.length - 1)
    : -1;

  const clampPosition = useCallback((x: number, y: number) => {
    const maxX = Math.max(8, window.innerWidth - PANEL_WIDTH - 8);
    const maxY = Math.max(8, window.innerHeight - 160);
    return { x: Math.min(Math.max(8, x), maxX), y: Math.min(Math.max(8, y), maxY) };
  }, []);

  const floatingPos =
    pos ??
    (typeof window !== "undefined"
      ? clampPosition(window.innerWidth - PANEL_WIDTH - 16, 156)
      : { x: 16, y: 156 });

  useEffect(() => {
    const onResize = () =>
      setPos((prev) => (prev ? clampPosition(prev.x, prev.y) : prev));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [clampPosition]);

  // Refresh matches as the document text changes.
  useEffect(() => {
    if (!target || !target.dom.isConnected) return;
    const dom = target.contentDOM;
    const handler = () => setDocVersion((value) => value + 1);
    dom.addEventListener("input", handler);
    return () => dom.removeEventListener("input", handler);
  }, [target]);

  // Reflect the matches in the editor via the find-highlight extension.
  useEffect(() => {
    if (!target || !target.dom.isConnected || !open) return;
    if (!find || matches.length === 0) {
      target.dispatch({ effects: clearFindHighlights.of(null) });
      return;
    }
    target.dispatch({
      effects: setFindHighlights.of({ matches, current: activeIndex }),
    });
  }, [target, open, find, matches, activeIndex]);

  // Clear the highlights when the panel is closed.
  useEffect(() => {
    if (open) return;
    if (target && target.dom.isConnected) {
      target.dispatch({ effects: clearFindHighlights.of(null) });
    }
  }, [open, target]);

  const navigateWith = useCallback(
    (editor: EditorView, dir: 1 | -1) => {
      if (!editor.dom.isConnected) return;
      const q = queryRef.current;
      const list = findAll(editor.state.doc.toString(), q);
      if (list.length === 0) return;
      const sel = editor.state.selection.main;
      let index = list.findIndex((m) => m.from === sel.from && m.to === sel.to);
      if (index < 0) {
        if (dir === 1) {
          index = list.findIndex((m) => m.from >= sel.to);
          if (index < 0) index = wrapAround ? 0 : list.length - 1;
        } else {
          index = -1;
          for (let i = list.length - 1; i >= 0; i -= 1) {
            if (list[i].to <= sel.from) {
              index = i;
              break;
            }
          }
          if (index < 0) index = wrapAround ? list.length - 1 : 0;
        }
      } else {
        index += dir;
        if (index < 0) index = wrapAround ? list.length - 1 : 0;
        if (index >= list.length) index = wrapAround ? 0 : list.length - 1;
      }
      const match = list[index];
      setTarget(editor);
      setCurrent(index);
      editor.dispatch({
        selection: { anchor: match.from, head: match.to },
        effects: EditorView.scrollIntoView(match.from, { y: "center" }),
      });
    },
    [wrapAround, setCurrent]
  );

  // Respond to workspace find/replace requests (Mod-f, Mod-h, F3, Shift-F3).
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<FindEventDetail>).detail;
      if (!detail) return;
      const editor = detail.view ?? getActiveView() ?? viewRef.current ?? view ?? null;
      if (editor) {
        viewRef.current = editor;
        setTarget(editor);
      }
      setOpen(true);
      if (detail.action === "open") {
        setReplaceMode(detail.replace);
      } else {
        if (detail.replace) setReplaceMode(true);
        if (editor) navigateWith(editor, detail.action === "next" ? 1 : -1);
      }
    };
    window.addEventListener(FIND_EVENT, handler);
    return () => window.removeEventListener(FIND_EVENT, handler);
  }, [view, navigateWith]);

  // Keep the prop-provided view as the target whenever it changes.
  useEffect(() => {
    if (view) viewRef.current = view;
  }, [view]);

  const close = () => {
    pushHistory(findHistory, find);
    pushHistory(replaceHistory, replace);
    setOpen(false);
    setDiff(null);
  };

  const doReplace = () => {
    const editor = target;
    if (!editor || !editor.dom.isConnected || !find) return;
    const text = editor.state.doc.toString();
    const list = findAll(text, queryRef.current);
    if (list.length === 0) return;
    const index = Math.min(Math.max(current, 0), list.length - 1);
    const match = list[index];
    const result = replaceOne(text, queryRef.current, match, replace, {
      regex,
      preserveCase,
    });
    if (result.error) {
      toast({ title: result.error, variant: "error" });
      return;
    }
    const inserted = result.text.slice(
      match.from,
      result.text.length - (text.length - match.to)
    );
    editor.dispatch({
      changes: { from: match.from, to: match.to, insert: inserted },
      selection: { anchor: match.from + inserted.length },
      userEvent: "input",
    });
    pushHistory(findHistory, find);
    pushHistory(replaceHistory, replace);
    setDocVersion((value) => value + 1);
  };

  const openDiff = () => {
    const editor = target;
    if (!editor || !editor.dom.isConnected || !find) return;
    const text = editor.state.doc.toString();
    const list = findAll(text, queryRef.current);
    if (list.length === 0) return;
    const rows = buildDiffPreview(text, queryRef.current, list, replace, {
      regex,
      preserveCase,
    });
    setDiff({ rows, count: list.length });
  };

  const commitDiff = () => {
    const editor = target;
    if (!editor || !editor.dom.isConnected) return;
    const text = editor.state.doc.toString();
    const list = findAll(text, queryRef.current);
    const result = replaceAll(text, queryRef.current, list, replace, {
      regex,
      preserveCase,
    });
    if (result.error) {
      toast({ title: result.error, variant: "error" });
      setDiff(null);
      return;
    }
    editor.dispatch({
      changes: { from: 0, to: text.length, insert: result.text },
      userEvent: "input",
    });
    pushHistory(findHistory, find);
    pushHistory(replaceHistory, replace);
    setDocVersion((value) => value + 1);
    setCurrent(0);
    setDiff(null);
    toast({
      title: `Replaced ${list.length} ${list.length === 1 ? "match" : "matches"}`,
      variant: "success",
    });
  };

  const toggleSelectionScope = () => {
    setFindInSelection((prev) => {
      const next = !prev;
      if (next && target && target.dom.isConnected) {
        const range = target.state.selection.main;
        setSelectionRange([range.from, range.to]);
      } else {
        setSelectionRange(null);
      }
      return next;
    });
  };

  const setDock = (next: boolean) => {
    if (onDockedChange) onDockedChange(next);
    else setInternalDocked(next);
  };

  const onFindKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowUp") {
      event.preventDefault();
      stepHistory(findHistory, findIndexRef, setFind, -1);
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      stepHistory(findHistory, findIndexRef, setFind, 1);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      findIndexRef.current = -1;
      pushHistory(findHistory, find);
      if (target) navigateWith(target, event.shiftKey ? -1 : 1);
    }
  };

  const onReplaceKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowUp") {
      event.preventDefault();
      stepHistory(replaceHistory, replaceIndexRef, setReplace, -1);
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      stepHistory(replaceHistory, replaceIndexRef, setReplace, 1);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      replaceIndexRef.current = -1;
      if (event.shiftKey) openDiff();
      else doReplace();
    }
  };

  const onDragStart = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (isDocked) return;
    const start = floatingPos;
    dragRef.current = { dx: event.clientX - start.x, dy: event.clientY - start.y };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onDragMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    setPos(clampPosition(event.clientX - drag.dx, event.clientY - drag.dy));
  };

  const onDragEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    dragRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      /* pointer already released */
    }
  };

  if (!open) return null;

  return (
    <>
      <div
        role="dialog"
        aria-label="Find and replace"
        style={isDocked ? undefined : { left: floatingPos.x, top: floatingPos.y, width: PANEL_WIDTH }}
        className={cn(
          "flex flex-col gap-2 rounded-xl border border-border/80 bg-popover/95 p-3 text-sm text-popover-foreground shadow-xl ring-1 ring-black/5 backdrop-blur-md dark:ring-white/5",
          isDocked
            ? "absolute top-12 right-3 z-30 w-[360px] max-w-[calc(100%-1.5rem)]"
            : "fixed z-40"
        )}
      >
        <div
          className={cn(
            "flex items-center gap-1 border-b border-border/50 pb-1",
            !isDocked && "cursor-move select-none"
          )}
          onPointerDown={onDragStart}
          onPointerMove={onDragMove}
          onPointerUp={onDragEnd}
        >
          {!isDocked ? <GripVertical className="size-3.5 text-muted-foreground" /> : null}
          <span className="text-xs font-medium">
            {replaceMode ? "Find and replace" : "Find"}
          </span>
          <div className="ml-auto flex items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={isDocked ? "Undock" : "Dock"}
              title={isDocked ? "Undock" : "Dock"}
              onClick={() => setDock(!isDocked)}
            >
              {isDocked ? <PinOff /> : <Pin />}
            </Button>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Close find"
              title="Close"
              onClick={close}
            >
              <X />
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <div className="relative flex flex-1 items-center">
            <Search className="pointer-events-none absolute left-2 size-3.5 text-muted-foreground" />
            <Input
              autoFocus
              value={find}
              onChange={(event) => setFind(event.target.value)}
              onKeyDown={onFindKeyDown}
              placeholder="Find"
              aria-label="Find"
              className="h-8 pl-7 text-sm"
            />
          </div>
          <span className="min-w-16 px-1.5 text-right text-[11px] font-medium text-muted-foreground tabular-nums">
            {find ? (matches.length ? `${activeIndex + 1} of ${matches.length}` : "No results") : ""}
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Previous match"
            title="Previous match (Shift+F3)"
            disabled={matches.length === 0}
            onClick={() => target && navigateWith(target, -1)}
          >
            <ChevronUp />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Next match"
            title="Next match (F3)"
            disabled={matches.length === 0}
            onClick={() => target && navigateWith(target, 1)}
          >
            <ChevronDown />
          </Button>
        </div>

        {replaceMode ? (
          <div className="flex items-center gap-1">
            <Input
              value={replace}
              onChange={(event) => setReplace(event.target.value)}
              onKeyDown={onReplaceKeyDown}
              placeholder="Replace"
              aria-label="Replace"
              className="h-8 flex-1 text-sm"
            />
            <Button variant="outline" size="xs" onClick={doReplace} disabled={matches.length === 0}>
              Replace
            </Button>
            <Button variant="outline" size="xs" onClick={openDiff} disabled={matches.length === 0}>
              Replace all
            </Button>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-0.5">
          <Toggle active={caseSensitive} label="Aa" title="Match case" onClick={() => setCaseSensitive((v) => !v)} />
          <Toggle active={wholeWord} label="Word" title="Whole word" onClick={() => setWholeWord((v) => !v)} />
          <Toggle active={regex} label=".*" title="Regular expression" onClick={() => setRegex((v) => !v)} />
          <Toggle active={findInSelection} label="Selection" title="Find in selection" onClick={toggleSelectionScope} />
          <Toggle active={preserveCase} label="Preserve" title="Preserve case" onClick={() => setPreserveCase((v) => !v)} />
          <Toggle active={wrapAround} label="Wrap" title="Wrap around" onClick={() => setWrapAround((v) => !v)} />
          <button
            type="button"
            aria-expanded={advanced}
            onClick={() => setAdvanced((value) => !value)}
            className="ml-auto rounded-md px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-muted"
          >
            {advanced ? "Hide options" : "Advanced"}
          </button>
        </div>

        {advanced ? (
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground">Scope</span>
            <Select
              value={scope}
              items={SCOPE_ITEMS}
              onValueChange={(value) => setScope((value ?? "all") as FindScope)}
            >
              <SelectTrigger size="sm" className="h-7 flex-1 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SCOPES.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}

        {!isDocked || (find && matches.length === 0) ? (
          <div className="flex items-center justify-between">
            {!isDocked ? (
              <button
                type="button"
                onClick={() => setPos(clampPosition(window.innerWidth - PANEL_WIDTH - 16, 156))}
                className="text-[11px] text-muted-foreground hover:text-foreground"
              >
                Reset position
              </button>
            ) : <span />}
            {find && matches.length === 0 ? (
              <span className="text-[11px] text-destructive">No matches</span>
            ) : null}
          </div>
        ) : null}
      </div>

      <Dialog open={diff !== null} onOpenChange={(next) => { if (!next) setDiff(null); }}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Diff preview</DialogTitle>
            <DialogDescription>
              {diff?.count ?? 0}{" "}
              {(diff?.count ?? 0) === 1 ? "replacement" : "replacements"} will be
              applied.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[50vh] overflow-y-auto rounded-lg border border-border/70 bg-muted/20">
            {(diff?.rows ?? []).map((row, index) => (
              <div
                key={`${row.line}-${index}`}
                className="flex items-baseline gap-2 border-b border-border/40 px-3 py-1.5 font-mono text-xs last:border-b-0"
              >
                <span className="w-8 shrink-0 text-right text-[11px] text-muted-foreground tabular-nums">
                  {row.line}
                </span>
                <div className="min-w-0 flex-1 break-all">
                  <span className="rounded bg-destructive/10 px-1 text-destructive line-through">
                    {row.before}
                  </span>
                  <span className="mx-1.5 text-muted-foreground">→</span>
                  <span className="rounded bg-emerald-500/10 px-1 text-emerald-600 dark:text-emerald-400">
                    {row.after}
                  </span>
                </div>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDiff(null)}>
              Cancel
            </Button>
            <Button onClick={commitDiff}>Commit replacements</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}