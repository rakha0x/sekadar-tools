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
import { toast } from "@/components/ui/toast";
import { LS } from "../../_lib/constants";
import { exportHtml } from "../../_lib/export/export";

type Appearance = "light" | "dark";

function initialAppearance(): Appearance {
  if (typeof window === "undefined") return "light";
  return localStorage.getItem(LS.exportAppearance) === "dark" ? "dark" : "light";
}

function AppearanceToggle({
  value,
  onChange,
}: {
  value: Appearance;
  onChange(a: Appearance): void;
}) {
  return (
    <div className="flex items-center gap-3">
      <label className="text-xs font-medium text-muted-foreground">Appearance</label>
      <div className="flex flex-1 gap-1 rounded-lg bg-muted p-1" role="radiogroup" aria-label="Appearance">
        {(["light", "dark"] as const).map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={value === option}
            onClick={() => onChange(option)}
            className={
              "flex-1 rounded-md px-3 py-1 text-xs capitalize transition-colors " +
              (value === option
                ? "bg-background font-medium text-foreground shadow-sm"
                : "text-muted-foreground hover:bg-background/50")
            }
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}

export interface ExportHtmlDialogProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  getPreviewRoot(): HTMLElement | null;
  title: string;
  text: string;
}

export function ExportHtmlDialog({
  open,
  onOpenChange,
  getPreviewRoot,
  title,
  text,
}: ExportHtmlDialogProps) {
  const [appearance, setAppearance] = useState<Appearance>(initialAppearance);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    const root = getPreviewRoot();
    if (!root) {
      toast({ title: "Nothing to export yet", description: "Open a document first.", variant: "error" });
      return;
    }
    setBusy(true);
    try {
      localStorage.setItem(LS.exportAppearance, appearance);
      await exportHtml({ title, text, previewRoot: root, appearance });
      toast({ title: "HTML exported", description: "A standalone .html file was downloaded.", variant: "success" });
      onOpenChange(false);
    } catch (error) {
      toast({
        title: "Export failed",
        description: error instanceof Error ? error.message : String(error),
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Export HTML</DialogTitle>
          <DialogDescription>
            A single standalone .html file that opens offline. Diagrams are inlined;
            math loads KaTeX from the CDN.
          </DialogDescription>
        </DialogHeader>
        <AppearanceToggle
          value={appearance}
          onChange={(next) => {
            setAppearance(next);
            localStorage.setItem(LS.exportAppearance, next);
          }}
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void run()} disabled={busy}>
            {busy ? "Exporting…" : "Export HTML"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
