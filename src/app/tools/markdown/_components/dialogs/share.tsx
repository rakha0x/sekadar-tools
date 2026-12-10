"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { toast } from "@/components/ui/toast";
import {
  createSnapshot,
  ShareError,
} from "../../_lib/share/snapshot";

type ShareMode = "view" | "edit";

export interface ShareDialogProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  title: string;
  text: string;
  /** Temporary tabs (snapshots, live sessions) cannot be re-shared. */
  temporary?: boolean;
  /** Live Share participants cannot create snapshots. */
  liveActive?: boolean;
}

export function ShareDialog({
  open,
  onOpenChange,
  title,
  text,
  temporary = false,
  liveActive = false,
}: ShareDialogProps) {
  const [mode, setMode] = useState<ShareMode>("view");
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [stored, setStored] = useState(false);

  const disabled = temporary || liveActive;
  const disabledReason = temporary
    ? "Temporary tabs cannot be shared"
    : "Not available while in a Live Share session";

  const create = async () => {
    setBusy(true);
    setUrl(null);
    try {
      const result = await createSnapshot({ title, text, mode });
      setUrl(result.url);
      setStored(result.stored);
    } catch (error) {
      if (error instanceof ShareError && error.code === "unconfigured") {
        toast({
          title: "Share service not configured",
          description:
            "Large snapshots need NEXT_PUBLIC_MARKDOWN_SHARE_URL.",
          variant: "error",
        });
      } else {
        toast({
          title: "Could not create share link",
          description: error instanceof Error ? error.message : String(error),
          variant: "error",
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: "Share link copied", variant: "success" });
    } catch {
      toast({ title: "Could not copy link", variant: "error" });
    }
  };

  const body = (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Label>Access</Label>
        <div
          className="flex flex-1 gap-1 rounded-lg bg-muted p-1"
          role="radiogroup"
          aria-label="Share access"
        >
          {(
            [
              { value: "view", label: "View only" },
              { value: "edit", label: "Can edit" },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={mode === option.value}
              disabled={busy || disabled}
              onClick={() => {
                setMode(option.value);
                setUrl(null);
              }}
              className={
                "flex-1 rounded-md px-3 py-1 text-xs transition-colors " +
                (mode === option.value
                  ? "bg-background font-medium text-foreground shadow-sm"
                  : "text-muted-foreground hover:bg-background/50")
              }
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        {mode === "view"
          ? "Opens a preview-only snapshot that is never saved to the Explorer."
          : "Opens an editable copy. The recipient edits their own copy."}
      </p>
      {url ? (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-muted-foreground">
            {stored ? "Stored snapshot (90 days)." : "Inline snapshot link."}
          </p>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded bg-muted px-2 py-1 text-xs">
              {url}
            </code>
            <Button size="xs" onClick={() => void copy()}>
              Copy link
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share snapshot</DialogTitle>
          <DialogDescription>
            A read-only or editable snapshot of this document as a link.
          </DialogDescription>
        </DialogHeader>
        {disabled ? (
          <Tooltip>
            <TooltipTrigger render={<div aria-disabled="true">{body}</div>} />
            <TooltipContent>{disabledReason}</TooltipContent>
          </Tooltip>
        ) : (
          body
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button onClick={() => void create()} disabled={busy || disabled}>
            {busy ? "Creating…" : "Create share link"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
