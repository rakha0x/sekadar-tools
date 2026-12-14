"use client";

import { useSyncExternalStore } from "react";
import type { HeadingInfo, TocOptions } from "../_lib/render/render";
import {
  naturalCompare,
  workspace,
} from "../_lib/storage/workspace-store";
import type { DocMeta, ViewMode } from "../_lib/types";
import { cn } from "@/lib/utils";

export interface StatusBarProps {
  text: string;
  saving: boolean;
  privateMode: boolean;
  cursorLine?: number;
  viewMode?: ViewMode;
  readOnly?: boolean;
  scrollSync?: boolean;
  onToggleScrollSync?: () => void;
  direction?: "ltr" | "rtl";
  onToggleDirection?: () => void;
}

const VIEW_MODE_LABELS: Record<ViewMode, string> = {
  split: "Split",
  edit: "Edit",
  preview: "Preview",
};

export function StatusBar({
  text,
  saving,
  privateMode,
  cursorLine,
  viewMode,
  readOnly,
  scrollSync,
  onToggleScrollSync,
  direction,
  onToggleDirection,
}: StatusBarProps) {
  const words = text.trim() === "" ? 0 : text.trim().split(/\s+/).filter(Boolean).length;
  const minutes = words === 0 ? 0 : Math.max(1, Math.ceil(words / 200));

  return (
    <div
      className="flex h-8 shrink-0 items-center justify-between gap-3 border-t border-border/60 bg-muted/25 px-3 text-[11px] text-muted-foreground select-none dark:bg-card/30"
      role="status"
    >
      <div className="flex min-w-0 items-center gap-2">
        {typeof cursorLine === "number" ? (
          <span className="tabular-nums">Ln {cursorLine}</span>
        ) : null}
        {viewMode ? (
          <span className="rounded bg-muted/80 px-1.5 py-0.5 text-[10px] font-medium text-foreground/80">
            {VIEW_MODE_LABELS[viewMode] ?? viewMode}
          </span>
        ) : null}
        {readOnly ? (
          <span className="rounded bg-muted/80 px-1.5 py-0.5 text-[10px] font-medium text-foreground/80">
            Read-only
          </span>
        ) : null}
        {privateMode ? (
          <span className="inline-flex items-center gap-1 rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
            <span className="size-1.5 rounded-full bg-amber-500" aria-hidden="true" />
            Incognito
          </span>
        ) : null}
      </div>

      <div className="hidden items-center gap-1.5 tabular-nums sm:flex">
        <span>{minutes} min read</span>
        <span aria-hidden="true">·</span>
        <span>{words} words</span>
        <span aria-hidden="true">·</span>
        <span>{text.length} chars</span>
      </div>

      <div className="flex items-center gap-2.5">
        {onToggleDirection ? (
          <button
            type="button"
            onClick={onToggleDirection}
            className="rounded px-1.5 py-0.5 text-[10px] font-medium uppercase transition-colors hover:bg-muted hover:text-foreground"
            title="Toggle text direction"
          >
            {direction ?? "ltr"}
          </button>
        ) : null}
        {onToggleScrollSync ? (
          <button
            type="button"
            onClick={onToggleScrollSync}
            aria-pressed={scrollSync}
            className={cn(
              "rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors hover:bg-muted",
              scrollSync ? "text-foreground" : "text-muted-foreground/70"
            )}
            title="Toggle scroll sync"
          >
            Sync
          </button>
        ) : null}
        <span className="inline-flex items-center gap-1.5">
          <span
            className={cn(
              "size-1.5 rounded-full",
              saving ? "animate-pulse bg-amber-500" : "bg-emerald-500"
            )}
            aria-hidden="true"
          />
          <span>{saving ? "Saving…" : "All changes saved"}</span>
        </span>
      </div>
    </div>
  );
}

export function useWorkspaceDocs(filter: "all" | "recent" | "favs", search: string): DocMeta[] {
  const state = useSyncExternalStore(workspace.subscribe, workspace.getSnapshot);
  const term = search.trim().toLowerCase();
  let docs = Object.values(state.docs);
  if (filter === "favs") docs = docs.filter((d) => d.favorite);
  if (filter === "recent") docs = [...docs].sort((a, b) => b.lastOpenedAt - a.lastOpenedAt).slice(0, 30);
  if (term) docs = docs.filter((d) => d.title.toLowerCase().includes(term));
  return [...docs].sort((a, b) => naturalCompare(a.title, b.title));
}

export function OutlineJumpHelper({
  headings,
  onJump,
}: {
  headings: HeadingInfo[];
  onJump(line: number): void;
}) {
  void headings;
  void onJump;
  return null;
}

export type { TocOptions };