"use client";

import { FileText, Lock, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import type { DocMeta } from "../_lib/types";
import { cn } from "@/lib/utils";

export interface TabInfo {
  id: string;
  doc: DocMeta | null;
  title: string;
  temporary: boolean;
  readOnly: boolean;
}

export function TabBar({
  tabs,
  activeId,
  onActivate,
  onClose,
  onCloseOthers,
  onCloseRight,
  onCloseLeft,
  onCloseAll,
  onReorder,
  onNewDoc,
}: {
  tabs: TabInfo[];
  activeId: string | null;
  onActivate(id: string): void;
  onClose(id: string): void;
  onCloseOthers(id: string): void;
  onCloseRight(id: string): void;
  onCloseLeft(id: string): void;
  onCloseAll(): void;
  onReorder(from: number, to: number): void;
  onNewDoc?: () => void;
}) {
  void onReorder;

  return (
    <div
      role="tablist"
      aria-label="Open documents"
      className="no-scrollbar flex h-10 shrink-0 items-center gap-1 overflow-x-auto border-b border-border/60 bg-muted/25 px-2 dark:bg-card/30"
    >
      {tabs.map((tab) => {
        const active = activeId === tab.id;
        const label = tab.doc?.title ?? tab.title;
        return (
          <ContextMenu key={tab.id}>
            <ContextMenuTrigger
              render={
                <div
                  role="tab"
                  aria-selected={active}
                  tabIndex={active ? 0 : -1}
                  onClick={() => onActivate(tab.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onActivate(tab.id);
                    } else if (e.key === "ArrowRight") {
                      (e.currentTarget.nextElementSibling as HTMLElement | null)?.focus();
                    } else if (e.key === "ArrowLeft") {
                      (e.currentTarget.previousElementSibling as HTMLElement | null)?.focus();
                    }
                  }}
                  title={label}
                  className={cn(
                    "group relative flex h-7.5 min-w-[100px] max-w-[200px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs transition-colors",
                    active
                      ? "bg-background font-medium text-foreground shadow-2xs ring-1 ring-border/70 before:absolute before:right-2 before:bottom-0 before:left-2 before:h-0.5 before:rounded-full before:bg-[#c5030c]"
                      : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                  )}
                >
                  {tab.readOnly ? (
                    <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  ) : (
                    <FileText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  )}
                  <span className="min-w-0 flex-1 truncate">{label}</span>
                  {tab.temporary ? (
                    <span
                      className="size-1.5 shrink-0 rounded-full bg-amber-500/80"
                      title="Unsaved / temporary"
                      aria-hidden="true"
                    />
                  ) : null}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Close ${label}`}
                    className={cn(
                      "size-5 shrink-0 transition-opacity",
                      active
                        ? "opacity-70 hover:opacity-100"
                        : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                    )}
                    onClick={(e) => {
                      e.stopPropagation();
                      onClose(tab.id);
                    }}
                  >
                    <X className="size-3" />
                  </Button>
                </div>
              }
            />
            <ContextMenuContent>
              <ContextMenuItem onClick={() => onClose(tab.id)}>Close</ContextMenuItem>
              <ContextMenuItem onClick={() => onCloseOthers(tab.id)}>Close others</ContextMenuItem>
              <ContextMenuItem onClick={() => onCloseRight(tab.id)}>Close to the right</ContextMenuItem>
              <ContextMenuItem onClick={() => onCloseLeft(tab.id)}>Close to the left</ContextMenuItem>
              <ContextMenuSeparator />
              <ContextMenuItem onClick={() => onCloseAll()}>Close all</ContextMenuItem>
            </ContextMenuContent>
          </ContextMenu>
        );
      })}
      {onNewDoc ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="New document"
          onClick={onNewDoc}
          className="size-7 shrink-0 rounded-md text-muted-foreground hover:text-foreground"
        >
          <Plus className="size-3.5" />
        </Button>
      ) : null}
    </div>
  );
}