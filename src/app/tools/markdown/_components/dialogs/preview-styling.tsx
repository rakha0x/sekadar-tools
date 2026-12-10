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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { VisualSettings } from "../../_lib/types";
import { DEFAULT_VISUAL_SETTINGS } from "../../_lib/types";
import { LS } from "../../_lib/constants";

const CODE_THEMES: VisualSettings["codeTheme"][] = [
  "github",
  "monokai",
  "atom-one",
  "dracula",
  "solarized",
  "nord",
];
const MERMAID_THEMES: VisualSettings["mermaidTheme"][] = [
  "default",
  "neutral",
  "dark",
  "forest",
  "base",
];

export function PreviewStylingDialog({
  open,
  onOpenChange,
  value,
  onChange,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  value: VisualSettings;
  onChange(next: VisualSettings): void;
}) {
  const [draft, setDraft] = useState<VisualSettings>(value);

  const set = <K extends keyof VisualSettings>(key: K, v: VisualSettings[K]) =>
    setDraft((prev) => ({ ...prev, [key]: v }));

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (v) setDraft(value);
        onOpenChange(v);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Preview styling</DialogTitle>
          <DialogDescription>
            Code theme, math font, diagram theme, and emoji skin tone.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Label className="w-28">Code theme</Label>
            <Select
              value={draft.codeTheme}
              onValueChange={(v: string | null) => {
                if (v && (CODE_THEMES as string[]).includes(v)) set("codeTheme", v as VisualSettings["codeTheme"]);
              }}
            >
              <SelectTrigger className="flex-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CODE_THEMES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <Label className="w-28">Math font</Label>
            <Select
              value={draft.mathFont}
              onValueChange={(v) => {
                if (v === "computer-modern" || v === "serif") set("mathFont", v);
              }}
            >
              <SelectTrigger className="flex-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="computer-modern">Computer modern</SelectItem>
                <SelectItem value="serif">Serif</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <Label className="w-28">Mermaid theme</Label>
            <Select
              value={draft.mermaidTheme}
              onValueChange={(v: string | null) => {
                if (v && (MERMAID_THEMES as string[]).includes(v)) set("mermaidTheme", v as VisualSettings["mermaidTheme"]);
              }}
            >
              <SelectTrigger className="flex-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MERMAID_THEMES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Switch
              checked={draft.mermaidStyle === "handDrawn"}
              onCheckedChange={(v) => set("mermaidStyle", v ? "handDrawn" : "classic")}
            />
            Hand-drawn diagrams
          </label>
          <div className="flex items-center gap-2">
            <Label className="w-28">Emoji tone</Label>
            <Select
              value={String(draft.emojiSkinTone)}
              onValueChange={(v) => {
                const n = Number(v);
                if (n >= 0 && n <= 5) set("emojiSkinTone", n as VisualSettings["emojiSkinTone"]);
              }}
            >
              <SelectTrigger className="flex-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">None</SelectItem>
                <SelectItem value="1">Light</SelectItem>
                <SelectItem value="2">Medium-light</SelectItem>
                <SelectItem value="3">Medium</SelectItem>
                <SelectItem value="4">Medium-dark</SelectItem>
                <SelectItem value="5">Dark</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              setDraft(DEFAULT_VISUAL_SETTINGS);
              onChange(DEFAULT_VISUAL_SETTINGS);
              try {
                localStorage.setItem(LS.visual, JSON.stringify(DEFAULT_VISUAL_SETTINGS));
              } catch {
                /* ignore */
              }
            }}
          >
            Reset defaults
          </Button>
          <Button
            onClick={() => {
              onChange(draft);
              try {
                localStorage.setItem(LS.visual, JSON.stringify(draft));
              } catch {
                /* ignore */
              }
              onOpenChange(false);
            }}
          >
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
