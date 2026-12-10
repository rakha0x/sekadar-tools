"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { EditorView } from "@codemirror/view";
import { Search } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

import {
  OPEN_DIALOG_EVENT,
  getActiveView,
  type OpenDialogDetail,
} from "../../_lib/editor/bridge";
import { insertSymbol } from "../../_lib/editor/commands";

interface SymbolItem {
  char: string;
  entity?: string;
  label: string;
}

// Common symbols. Where a named HTML entity exists it is inserted as
// `&name;` (Markdown passes entities through), otherwise the literal char.
const SYMBOLS: SymbolItem[] = [
  { char: "×", entity: "&times;", label: "multiply times" },
  { char: "÷", entity: "&divide;", label: "divide" },
  { char: "±", entity: "&plusmn;", label: "plus minus" },
  { char: "≠", entity: "&ne;", label: "not equal" },
  { char: "≤", entity: "&le;", label: "less or equal" },
  { char: "≥", entity: "&ge;", label: "greater or equal" },
  { char: "≈", entity: "&asymp;", label: "approximately equal" },
  { char: "∞", entity: "&infin;", label: "infinity" },
  { char: "√", entity: "&radic;", label: "square root" },
  { char: "∑", entity: "&sum;", label: "summation" },
  { char: "∫", entity: "&int;", label: "integral" },
  { char: "π", entity: "&pi;", label: "pi" },
  { char: "μ", entity: "&mu;", label: "mu" },
  { char: "κ", label: "kappa" },
  { char: "λ", label: "lambda" },
  { char: "α", label: "alpha" },
  { char: "β", label: "beta" },
  { char: "→", entity: "&rarr;", label: "right arrow" },
  { char: "←", entity: "&larr;", label: "left arrow" },
  { char: "↑", entity: "&uarr;", label: "up arrow" },
  { char: "↓", entity: "&darr;", label: "down arrow" },
  { char: "↔", entity: "&harr;", label: "left right arrow" },
  { char: "↵", entity: "&crarr;", label: "return enter" },
  { char: "°", entity: "&deg;", label: "degree" },
  { char: "§", entity: "&sect;", label: "section" },
  { char: "¶", entity: "&para;", label: "paragraph pilcrow" },
  { char: "©", entity: "&copy;", label: "copyright" },
  { char: "®", entity: "&reg;", label: "registered" },
  { char: "™", entity: "&trade;", label: "trademark" },
  { char: "€", entity: "&euro;", label: "euro" },
  { char: "£", entity: "&pound;", label: "pound" },
  { char: "¥", entity: "&yen;", label: "yen" },
  { char: "¢", entity: "&cent;", label: "cent" },
  { char: "…", entity: "&hellip;", label: "ellipsis" },
  { char: "—", entity: "&mdash;", label: "em dash" },
  { char: "–", entity: "&ndash;", label: "en dash" },
  { char: "·", entity: "&middot;", label: "middle dot" },
  { char: "“", entity: "&ldquo;", label: "left double quote" },
  { char: "”", entity: "&rdquo;", label: "right double quote" },
  { char: "‘", entity: "&lsquo;", label: "left single quote" },
  { char: "’", entity: "&rsquo;", label: "right single quote" },
  { char: "«", entity: "&laquo;", label: "left guillemet" },
  { char: "»", entity: "&raquo;", label: "right guillemet" },
  { char: "✓", entity: "&check;", label: "check tick" },
  { char: "✗", label: "cross ballot" },
  { char: "★", entity: "&starf;", label: "star filled" },
  { char: "♥", entity: "&hearts;", label: "heart suit" },
  { char: "•", entity: "&bull;", label: "bullet" },
  { char: "†", entity: "&dagger;", label: "dagger" },
  { char: "‡", entity: "&Dagger;", label: "double dagger" },
  { char: "⊗", entity: "&otimes;", label: "circled times tensor" },
  { char: "⌘", label: "command" },
];

export function SymbolsDialog() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const viewRef = useRef<EditorView | null>(null);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<OpenDialogDetail>).detail;
      if (detail?.name !== "symbols") return;
      viewRef.current = detail.view ?? getActiveView();
      setQuery("");
      setOpen(true);
    };
    window.addEventListener(OPEN_DIALOG_EVENT, handler);
    return () => window.removeEventListener(OPEN_DIALOG_EVENT, handler);
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SYMBOLS;
    return SYMBOLS.filter(
      (item) =>
        item.char === query ||
        item.label.toLowerCase().includes(q) ||
        (item.entity ? item.entity.toLowerCase().includes(q) : false)
    );
  }, [query]);

  const insert = (item: SymbolItem) => {
    const view = viewRef.current;
    if (!view || !view.dom.isConnected) return;
    insertSymbol(view, item.entity ?? item.char);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Symbols & entities</DialogTitle>
          <DialogDescription>
            Click a symbol to insert it at the cursor. The dialog stays open so
            you can insert several.
          </DialogDescription>
        </DialogHeader>

        <label className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2 size-3.5 text-muted-foreground" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search symbols"
            aria-label="Search symbols"
            className="h-8 w-full rounded-lg border border-border bg-background pr-2 pl-7 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
        </label>

        <div className="max-h-[320px] overflow-y-auto">
          {results.length === 0 ? (
            <p className="p-3 text-xs text-muted-foreground">No symbols found.</p>
          ) : (
            <div className="grid grid-cols-6 gap-1 sm:grid-cols-8">
              {results.map((item) => (
                <button
                  key={`${item.label}-${item.char}`}
                  type="button"
                  title={item.entity ? `${item.label} (${item.entity})` : item.label}
                  aria-label={item.label}
                  onClick={() => insert(item)}
                  className="flex aspect-square items-center justify-center rounded-lg border border-border/60 text-lg hover:bg-muted"
                >
                  {item.char}
                </button>
              ))}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}