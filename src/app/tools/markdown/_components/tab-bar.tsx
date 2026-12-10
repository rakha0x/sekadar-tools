"use client";

import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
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
}) {
  void onCloseOthers;
  void onCloseRight;
  void onCloseLeft;
  void onCloseAll;
  void onReorder;

  return (
    <div
      role="tablist"
      aria-label="Open documents"
      className="flex items-center gap-1 overflow-x-auto border-b border-border/60 px-2 py-1"
    >
      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tab"
          aria-selected={activeId === tab.id}
          tabIndex={activeId === tab.id ? 0 : -1}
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
          title={tab.title}
          className={cn(
            "group flex max-w-48 shrink-0 cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs hover:bg-muted",
            activeId === tab.id && "bg-muted font-medium"
          )}
        >
          <span className="min-w-0 flex-1 truncate">
            {tab.doc?.title ?? tab.title}
            {tab.temporary ? " •" : ""}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={`Close ${tab.doc?.title ?? tab.title}`}
            className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
            onClick={(e) => {
              e.stopPropagation();
              onClose(tab.id);
            }}
          >
            <X className="size-3" />
          </Button>
        </div>
      ))}
    </div>
  );
}
