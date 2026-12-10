"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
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
import { insertImage, insertVideo } from "../../_lib/editor/commands";
import { MediaError, uploadMedia } from "../../_lib/media/upload";

type Tab = "url" | "upload";

function isLive(view: EditorView | null): view is EditorView {
  return !!view && view.dom.isConnected;
}

export function ImageDialog() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("url");
  const [alt, setAlt] = useState("");
  const [url, setUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const viewRef = useRef<EditorView | null>(null);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<OpenDialogDetail>).detail;
      if (detail?.name !== "image") return;
      viewRef.current = detail.view ?? getActiveView();
      setTab("url");
      setAlt("");
      setUrl("");
      setUploading(false);
      setOpen(true);
    };
    window.addEventListener(OPEN_DIALOG_EVENT, handler);
    return () => window.removeEventListener(OPEN_DIALOG_EVENT, handler);
  }, []);

  const insertUrl = () => {
    const view = viewRef.current;
    const value = url.trim();
    if (!isLive(view) || !value) return;
    if (/\.(?:mp4|webm|ogg)$/i.test(value.split(/[?#]/)[0])) {
      insertVideo(view, value);
    } else {
      insertImage(view, alt.trim(), value);
    }
    view.focus();
    setOpen(false);
  };

  const onFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const startView = viewRef.current;
    setUploading(true);
    void (async () => {
      try {
        const result = await uploadMedia(file);
        if (!isLive(startView)) return;
        const label = file.name.replace(/[[\]()]/g, "").trim() || "media";
        if (result.kind === "video") {
          insertVideo(startView, result.url);
        } else {
          insertImage(startView, label, result.url);
        }
        startView.focus();
        setOpen(false);
      } catch (error) {
        // A declined consent prompt aborts silently; every other failure is
        // already reported by uploadMedia's own toast.
        if (error instanceof MediaError && error.code === "consent") return;
      } finally {
        setUploading(false);
      }
    })();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Insert image or video</DialogTitle>
          <DialogDescription>
            Link to a file or upload one. Pasting or dropping media into the
            editor uses the same upload pipeline.
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-1 rounded-lg bg-muted p-1" role="tablist">
          {(["url", "upload"] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => setTab(value)}
              className={
                "flex-1 rounded-md px-2 py-1 text-sm " +
                (tab === value
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground")
              }
            >
              {value === "url" ? "URL" : "Upload"}
            </button>
          ))}
        </div>

        {tab === "url" ? (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground" htmlFor="md-image-alt">
                Alt text
              </label>
              <Input
                id="md-image-alt"
                value={alt}
                onChange={(event) => setAlt(event.target.value)}
                placeholder="Description"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground" htmlFor="md-image-url">
                URL
              </label>
              <Input
                id="md-image-url"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://"
                onKeyDown={(event) => {
                  if (event.key === "Enter") insertUrl();
                }}
              />
            </div>
            <p className="text-[11px] text-muted-foreground">
              URLs ending in .mp4, .webm or .ogg are inserted as a video element.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">File</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/ogg"
                disabled={uploading}
                onChange={onFile}
                className="block w-full cursor-pointer rounded-lg border border-input bg-transparent px-2 py-1.5 text-sm file:mr-2 file:rounded-md file:border-0 file:bg-muted file:px-2 file:py-1 file:text-xs"
              />
            </label>
            <p className="text-[11px] text-muted-foreground">
              Images up to 25 MB (large images are converted to WebP under 300
              KB), GIFs up to 5 MB, videos up to 10 MB.
            </p>
            {uploading ? (
              <p className="text-xs text-muted-foreground">Uploading…</p>
            ) : null}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          {tab === "url" ? (
            <Button onClick={insertUrl} disabled={!url.trim()}>
              Insert
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}