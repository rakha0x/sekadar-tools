"use client";

import { useEffect, useState } from "react";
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

import type { InsertDialogProps } from "../../_lib/editor/bridge";
import { insertLink } from "../../_lib/editor/commands";

interface ExistingLink {
  from: number;
  to: number;
  text: string;
  url: string;
}

function findLinkAt(view: EditorView, pos: number): ExistingLink | null {
  const line = view.state.doc.lineAt(pos);
  const re = /\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(line.text))) {
    const from = line.from + match.index;
    const to = from + match[0].length;
    if (pos >= from && pos <= to) {
      return { from, to, text: match[1], url: match[2] };
    }
  }
  return null;
}

export function LinkDialog({ open, onOpenChange, view }: InsertDialogProps) {
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [editing, setEditing] = useState<ExistingLink | null>(null);

  useEffect(() => {
    if (!open || !view) return;
    const range = view.state.selection.main;
    const link = findLinkAt(view, range.from);
    if (link) {
      setEditing(link);
      setText(link.text);
      setUrl(link.url);
    } else {
      setEditing(null);
      setText(view.state.sliceDoc(range.from, range.to));
      setUrl("");
    }
  }, [open, view]);

  const submit = () => {
    if (!view || !url) return;
    if (editing) {
      const md = `[${text}](${url})`;
      view.dispatch({
        changes: { from: editing.from, to: editing.to, insert: md },
        selection: { anchor: editing.from + md.length },
        userEvent: "input",
      });
    } else {
      insertLink(view, text, url);
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? "Edit link" : "Insert link"}</DialogTitle>
          <DialogDescription>
            {editing
              ? "Editing an existing Markdown link."
              : "Insert a Markdown link. Select text first to use it as the label."}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-xs text-muted-foreground" htmlFor="md-link-text">
              Text
            </label>
            <Input
              id="md-link-text"
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Link text"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-muted-foreground" htmlFor="md-link-url">
              URL
            </label>
            <Input
              id="md-link-url"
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
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!url}>
            {editing ? "Update link" : "Insert link"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
