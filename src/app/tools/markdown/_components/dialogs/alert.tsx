"use client";

import { useEffect, useRef, useState } from "react";
import type { EditorView } from "@codemirror/view";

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
import { insertAlert, type AlertType } from "../../_lib/editor/commands";

const ALERT_TYPES: { type: AlertType; label: string; hint: string }[] = [
  { type: "NOTE", label: "Note", hint: "Useful information" },
  { type: "TIP", label: "Tip", hint: "Helpful advice" },
  { type: "IMPORTANT", label: "Important", hint: "Key information" },
  { type: "WARNING", label: "Warning", hint: "Urgent attention" },
  { type: "CAUTION", label: "Caution", hint: "Possible risk" },
];

function isLive(view: EditorView | null): view is EditorView {
  return !!view && view.dom.isConnected;
}

export function AlertDialog() {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<AlertType>("NOTE");
  const [text, setText] = useState("");
  const viewRef = useRef<EditorView | null>(null);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<OpenDialogDetail>).detail;
      if (detail?.name !== "alert") return;
      viewRef.current = detail.view ?? getActiveView();
      setType("NOTE");
      setText("");
      setOpen(true);
    };
    window.addEventListener(OPEN_DIALOG_EVENT, handler);
    return () => window.removeEventListener(OPEN_DIALOG_EVENT, handler);
  }, []);

  const submit = () => {
    const view = viewRef.current;
    if (!isLive(view)) return;
    insertAlert(view, type, text);
    view.focus();
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Insert alert</DialogTitle>
          <DialogDescription>
            A GitHub-style callout block rendered with a colored label.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-1" role="radiogroup" aria-label="Alert type">
          {ALERT_TYPES.map((option) => {
            const selected = option.type === type;
            return (
              <button
                key={option.type}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setType(option.type)}
                className={
                  "flex items-center justify-between rounded-lg border px-3 py-2 text-left text-sm " +
                  (selected ? "border-primary bg-primary/10" : "border-border")
                }
              >
                <span>{option.label}</span>
                <span className="text-xs text-muted-foreground">{option.hint}</span>
              </button>
            );
          })}
        </div>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={3}
          placeholder="Alert text (one line per blockquote line)"
          aria-label="Alert text"
          className="w-full resize-y rounded-lg border border-input bg-transparent p-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={submit}>Insert</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}