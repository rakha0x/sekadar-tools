"use client";

import { useSyncExternalStore } from "react";
import type { HeadingInfo, TocOptions } from "../_lib/render/render";
import {
  naturalCompare,
  workspace,
} from "../_lib/storage/workspace-store";
import type { DocMeta } from "../_lib/types";

export interface StatusBarProps {
  text: string;
  saving: boolean;
  privateMode: boolean;
}

export function StatusBar({ text, saving, privateMode }: StatusBarProps) {
  const words = text.trim() === "" ? 0 : text.trim().split(/\s+/).filter(Boolean).length;
  const minutes = words === 0 ? 0 : Math.max(1, Math.ceil(words / 200));
  return (
    <div
      className="flex items-center gap-3 border-t border-border/60 px-3 py-1 text-xs text-muted-foreground"
      role="status"
    >
      <span className="mx-auto">
        {minutes} Min Read · {words} Words · {text.length} Chars
      </span>
      <span className="ml-auto flex items-center gap-2">
        {privateMode ? <span>Incognito</span> : null}
        <span>{saving ? "Saving…" : "All changes saved"}</span>
      </span>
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
