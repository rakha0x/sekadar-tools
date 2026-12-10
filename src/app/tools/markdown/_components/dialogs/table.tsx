"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import type { EditorView } from "@codemirror/view";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import {
  OPEN_DIALOG_EVENT,
  getActiveView,
  type OpenDialogDetail,
} from "../../_lib/editor/bridge";
import { insertTable } from "../../_lib/editor/commands";
import { LIMITS } from "../../_lib/constants";

const GRID = 8;

const MOVES = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
} as const;

function isLive(view: EditorView | null): view is EditorView {
  return !!view && view.dom.isConnected;
}

export function TableDialog() {
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState({ rows: 0, cols: 0 });
  const [active, setActive] = useState({ rows: 2, cols: 3 });
  const [custom, setCustom] = useState(false);
  const [customCols, setCustomCols] = useState("3");
  const [customRows, setCustomRows] = useState("3");
  const viewRef = useRef<EditorView | null>(null);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<OpenDialogDetail>).detail;
      if (detail?.name !== "table") return;
      viewRef.current = detail.view ?? getActiveView();
      setHover({ rows: 0, cols: 0 });
      setActive({ rows: 2, cols: 3 });
      setCustom(false);
      setCustomCols("3");
      setCustomRows("3");
      setOpen(true);
    };
    window.addEventListener(OPEN_DIALOG_EVENT, handler);
    return () => window.removeEventListener(OPEN_DIALOG_EVENT, handler);
  }, []);

  const insert = (rows: number, cols: number) => {
    const view = viewRef.current;
    if (!isLive(view)) return;
    insertTable(view, cols, rows);
    view.focus();
    setOpen(false);
  };

  const onGridKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const move = MOVES[event.key as keyof typeof MOVES];
    if (move) {
      event.preventDefault();
      setActive((prev) => ({
        rows: Math.min(GRID, Math.max(1, prev.rows + move[0])),
        cols: Math.min(GRID, Math.max(1, prev.cols + move[1])),
      }));
      setHover({ rows: 0, cols: 0 });
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      insert(active.rows, active.cols);
    }
  };

  const limit = LIMITS.tableMaxCustom;
  const clampCustom = (value: string): number => {
    const parsed = Math.floor(Number(value));
    if (!Number.isFinite(parsed)) return 1;
    return Math.min(limit, Math.max(1, parsed));
  };

  const columns = hover.cols || active.cols;
  const rows = hover.rows || active.rows;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Insert table</DialogTitle>
          <DialogDescription>
            Hover the grid to size the table, or open the custom size form.
          </DialogDescription>
        </DialogHeader>

        <div
          role="grid"
          aria-label="Table size"
          tabIndex={0}
          onKeyDown={onGridKeyDown}
          onMouseLeave={() => setHover({ rows: 0, cols: 0 })}
          className="grid w-fit grid-cols-8 gap-0.5 rounded-lg p-0.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {Array.from({ length: GRID }, (_, rowIndex) =>
            Array.from({ length: GRID }, (_, colIndex) => {
              const cellRow = rowIndex + 1;
              const cellCol = colIndex + 1;
              const selected = cellRow <= hover.rows && cellCol <= hover.cols;
              const isActive =
                cellRow === active.rows && cellCol === active.cols && !hover.rows;
              return (
                <button
                  key={`${cellRow}-${cellCol}`}
                  type="button"
                  tabIndex={-1}
                  aria-label={`${cellRow} rows by ${cellCol} columns`}
                  onMouseEnter={() => setHover({ rows: cellRow, cols: cellCol })}
                  onClick={() => insert(cellRow, cellCol)}
                  className={
                    "size-5 rounded-sm border " +
                    (selected
                      ? "border-primary bg-primary/40"
                      : isActive
                        ? "border-ring bg-muted"
                        : "border-border bg-muted/40")
                  }
                />
              );
            })
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          {rows} {rows === 1 ? "row" : "rows"} × {columns}{" "}
          {columns === 1 ? "column" : "columns"}
        </p>

        {custom ? (
          <div className="flex flex-col gap-3 rounded-lg border border-border/60 p-3">
            <div className="flex gap-3">
              <label className="flex flex-1 flex-col gap-1">
                <span className="text-xs text-muted-foreground">Columns</span>
                <Input
                  type="number"
                  min={1}
                  max={limit}
                  value={customCols}
                  onChange={(event) => setCustomCols(event.target.value)}
                />
              </label>
              <label className="flex flex-1 flex-col gap-1">
                <span className="text-xs text-muted-foreground">Rows</span>
                <Input
                  type="number"
                  min={1}
                  max={limit}
                  value={customRows}
                  onChange={(event) => setCustomRows(event.target.value)}
                />
              </label>
            </div>
            <Button
              onClick={() => insert(clampCustom(customRows), clampCustom(customCols))}
            >
              Insert table
            </Button>
          </div>
        ) : (
          <Button variant="outline" onClick={() => setCustom(true)}>
            Custom table…
          </Button>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}