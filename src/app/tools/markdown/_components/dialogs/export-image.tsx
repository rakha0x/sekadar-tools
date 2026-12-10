"use client";

import { useRef, useState } from "react";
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
import { LS } from "../../_lib/constants";
import { exportPng } from "../../_lib/export/export";

type Appearance = "light" | "dark";

function initialAppearance(): Appearance {
  if (typeof window === "undefined") return "light";
  return localStorage.getItem(LS.exportAppearance) === "dark" ? "dark" : "light";
}

export interface ExportImageDialogProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  getPreviewRoot(): HTMLElement | null;
  title: string;
}

export function ExportImageDialog({
  open,
  onOpenChange,
  getPreviewRoot,
  title,
}: ExportImageDialogProps) {
  const [appearance, setAppearance] = useState<Appearance>(initialAppearance);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const controllerRef = useRef<AbortController | null>(null);

  const run = async () => {
    const root = getPreviewRoot();
    if (!root) {
      toast({
        title: "Nothing to export yet",
        description: "Open a document first.",
        variant: "error",
      });
      return;
    }
    const controller = new AbortController();
    controllerRef.current = controller;
    setBusy(true);
    setProgress(0);
    try {
      localStorage.setItem(LS.exportAppearance, appearance);
      await exportPng({
        title,
        previewRoot: root,
        appearance,
        signal: controller.signal,
        onProgress: setProgress,
      });
      toast({
        title: "Image exported",
        description: "A PNG file was downloaded.",
        variant: "success",
      });
      onOpenChange(false);
    } catch (error) {
      if (controller.signal.aborted) {
        toast({ title: "Export cancelled" });
      } else {
        toast({
          title: "Export failed",
          description: error instanceof Error ? error.message : String(error),
          variant: "error",
        });
      }
    } finally {
      controllerRef.current = null;
      setBusy(false);
    }
  };

  const cancel = () => {
    controllerRef.current?.abort();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Export image</DialogTitle>
          <DialogDescription>
            Renders the document to a PNG file at 2× scale.
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-muted-foreground">
            Appearance
          </span>
          <div
            className="flex flex-1 gap-1 rounded-lg bg-muted p-1"
            role="radiogroup"
            aria-label="Appearance"
          >
            {(["light", "dark"] as const).map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={appearance === option}
                disabled={busy}
                onClick={() => {
                  setAppearance(option);
                  localStorage.setItem(LS.exportAppearance, option);
                }}
                className={
                  "flex-1 rounded-md px-3 py-1 text-xs capitalize transition-colors " +
                  (appearance === option
                    ? "bg-background font-medium text-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-background/50")
                }
              >
                {option}
              </button>
            ))}
          </div>
        </div>
        {busy ? (
          <div
            className="h-1.5 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
          >
            <div
              className="h-full rounded-full bg-primary transition-[width]"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
        ) : null}
        <DialogFooter>
          {busy ? (
            <Button variant="outline" onClick={cancel}>
              Cancel
            </Button>
          ) : (
            <>
              <Button
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button onClick={() => void run()} disabled={busy}>
                Export PNG
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
