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
import { toast } from "@/components/ui/toast";

import {
  OPEN_DIALOG_EVENT,
  getActiveView,
  type OpenDialogDetail,
} from "../../_lib/editor/bridge";
import { insertEmoji } from "../../_lib/editor/commands";
import {
  EMOJI_GROUPS,
  primaryName,
  searchEmoji,
  withSkinTone,
  type EmojiEntry,
} from "../../_lib/emoji/catalog";

const RENDER_LIMIT = 240;

const TONES = [
  { value: 0, label: "Default", swatch: "✋" },
  { value: 1, label: "Light", swatch: "\u{1F3FB}" },
  { value: 2, label: "Medium light", swatch: "\u{1F3FC}" },
  { value: 3, label: "Medium", swatch: "\u{1F3FD}" },
  { value: 4, label: "Medium dark", swatch: "\u{1F3FE}" },
  { value: 5, label: "Dark", swatch: "\u{1F3FF}" },
];

export function EmojiDialog() {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<string>(EMOJI_GROUPS[0]?.name ?? "");
  const [query, setQuery] = useState("");
  const [tone, setTone] = useState(0);
  const [selected, setSelected] = useState<EmojiEntry[]>([]);
  const viewRef = useRef<EditorView | null>(null);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<OpenDialogDetail>).detail;
      if (detail?.name !== "emoji") return;
      viewRef.current = detail.view ?? getActiveView();
      setQuery("");
      setTone(0);
      setSelected([]);
      setCategory(EMOJI_GROUPS[0]?.name ?? "");
      setOpen(true);
    };
    window.addEventListener(OPEN_DIALOG_EVENT, handler);
    return () => window.removeEventListener(OPEN_DIALOG_EVENT, handler);
  }, []);

  const searching = query.trim().length > 0;

  const entries = useMemo(() => {
    if (searching) return searchEmoji(query);
    return EMOJI_GROUPS.find((group) => group.name === category)?.entries ?? [];
  }, [searching, query, category]);

  const visible = entries.slice(0, RENDER_LIMIT);

  const toggle = (entry: EmojiEntry) => {
    const name = primaryName(entry);
    setSelected((prev) =>
      prev.some((item) => primaryName(item) === name)
        ? prev.filter((item) => primaryName(item) !== name)
        : [...prev, entry]
    );
  };

  const isSelected = (entry: EmojiEntry) => {
    const name = primaryName(entry);
    return selected.some((item) => primaryName(item) === name);
  };

  const copySelected = () => {
    if (selected.length === 0) return;
    const text = selected.map((entry) => withSkinTone(entry.emoji, tone)).join(" ");
    void navigator.clipboard?.writeText(text).then(
      () => toast({ title: "Copied to clipboard", variant: "success" }),
      () => toast({ title: "Could not copy to clipboard", variant: "error" })
    );
  };

  const insertSelected = () => {
    const view = viewRef.current;
    if (!view || !view.dom.isConnected || selected.length === 0) return;
    const text = selected.map((entry) => `:${primaryName(entry)}:`).join(" ");
    insertEmoji(view, text);
    view.focus();
    setSelected([]);
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Insert emoji</DialogTitle>
          <DialogDescription>
            Pick emoji, choose a skin tone, then insert them as shortcodes.
          </DialogDescription>
        </DialogHeader>

        <label className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2 size-3.5 text-muted-foreground" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search emoji"
            aria-label="Search emoji"
            className="h-8 w-full rounded-lg border border-border bg-background pr-2 pl-7 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
        </label>

        <div className="flex gap-1 overflow-x-auto pb-1" role="tablist" aria-label="Emoji category">
          {EMOJI_GROUPS.map((group) => (
            <button
              key={group.name}
              type="button"
              role="tab"
              aria-selected={!searching && category === group.name}
              onClick={() => {
                setQuery("");
                setCategory(group.name);
              }}
              className={
                "shrink-0 rounded-md px-2 py-1 text-xs " +
                (!searching && category === group.name
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:bg-muted/60")
              }
            >
              {group.name}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <span className="text-xs text-muted-foreground">Skin tone</span>
          {TONES.map((item) => (
            <button
              key={item.value}
              type="button"
              title={item.label}
              aria-label={item.label}
              aria-pressed={tone === item.value}
              onClick={() => setTone(item.value)}
              className={
                "flex size-6 items-center justify-center rounded-md border text-sm " +
                (tone === item.value
                  ? "border-primary bg-primary/10"
                  : "border-border hover:bg-muted")
              }
            >
              {item.swatch}
            </button>
          ))}
        </div>

        <div className="max-h-[260px] overflow-y-auto">
          {visible.length === 0 ? (
            <p className="p-3 text-xs text-muted-foreground">No emoji found.</p>
          ) : (
            <div className="grid grid-cols-8 gap-1">
              {visible.map((entry) => (
                <button
                  key={`${primaryName(entry)}-${entry.emoji}`}
                  type="button"
                  title={`:${primaryName(entry)}:`}
                  aria-label={primaryName(entry)}
                  aria-pressed={isSelected(entry)}
                  onClick={() => toggle(entry)}
                  className={
                    "flex aspect-square items-center justify-center rounded-lg border text-2xl " +
                    (isSelected(entry)
                      ? "border-primary bg-primary/15"
                      : "border-border/40 hover:bg-muted")
                  }
                >
                  {withSkinTone(entry.emoji, tone)}
                </button>
              ))}
            </div>
          )}
          {entries.length > RENDER_LIMIT ? (
            <p className="p-2 text-center text-[11px] text-muted-foreground">
              Showing {RENDER_LIMIT} of {entries.length} — refine your search.
            </p>
          ) : null}
        </div>

        {selected.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border/60 p-1.5">
            {selected.map((entry) => (
              <button
                key={`${primaryName(entry)}-${entry.emoji}`}
                type="button"
                title={`Remove :${primaryName(entry)}:`}
                onClick={() => toggle(entry)}
                className="rounded-md px-1 text-lg hover:bg-muted"
              >
                {withSkinTone(entry.emoji, tone)}
              </button>
            ))}
          </div>
        ) : null}

        <DialogFooter>
          <Button variant="outline" onClick={copySelected} disabled={selected.length === 0}>
            Copy selected
          </Button>
          <Button onClick={insertSelected} disabled={selected.length === 0}>
            Insert
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}