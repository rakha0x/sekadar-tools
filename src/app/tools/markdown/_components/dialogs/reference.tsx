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
import { Input } from "@/components/ui/input";

import {
  OPEN_DIALOG_EVENT,
  getActiveView,
  type OpenDialogDetail,
} from "../../_lib/editor/bridge";
import { insertReference } from "../../_lib/editor/commands";

export function ReferenceDialog() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [ref, setRef] = useState("");
  const [url, setUrl] = useState("");
  const viewRef = useRef<EditorView | null>(null);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<OpenDialogDetail>).detail;
      if (detail?.name !== "reference") return;
      const view = detail.view ?? getActiveView();
      viewRef.current = view;
      if (view) {
        const range = view.state.selection.main;
        setText(view.state.sliceDoc(range.from, range.to));
      } else {
        setText("");
      }
      setRef("");
      setUrl("");
      setOpen(true);
    };
    window.addEventListener(OPEN_DIALOG_EVENT, handler);
    return () => window.removeEventListener(OPEN_DIALOG_EVENT, handler);
  }, []);

  const submit = () => {
    const view = viewRef.current;
    const id = ref.trim();
    const target = url.trim();
    if (!view || !view.dom.isConnected || !id || !target) return;
    insertReference(view, text, id, target);
    view.focus();
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Insert reference</DialogTitle>
          <DialogDescription>
            Adds an inline reference link and appends its definition at the end
            of the document.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-xs text-muted-foreground" htmlFor="md-ref-text">
              Text
            </label>
            <Input
              id="md-ref-text"
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Label (defaults to the selection)"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-muted-foreground" htmlFor="md-ref-id">
              Reference id
            </label>
            <Input
              id="md-ref-id"
              value={ref}
              onChange={(event) => setRef(event.target.value)}
              placeholder="reference-id"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-muted-foreground" htmlFor="md-ref-url">
              URL
            </label>
            <Input
              id="md-ref-url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://"
              onKeyDown={(event) => {
                if (event.key === "Enter") submit();
              }}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!ref.trim() || !url.trim()}>
            Insert
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}