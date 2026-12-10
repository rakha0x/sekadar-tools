"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { APP_VERSION } from "../../_lib/constants";

export function AboutDialog({
  open,
  onOpenChange,
  onShowReleaseNotes,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  onShowReleaseNotes(): void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>About Markdown</DialogTitle>
          <DialogDescription>
            Local-first Markdown editor. Version {APP_VERSION}.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2 text-sm">
          <a
            className="text-primary underline-offset-4 hover:underline"
            href="https://github.com/rakha-elctrnx/sekadar-tools"
            target="_blank"
            rel="noopener noreferrer"
          >
            View on GitHub
          </a>
          <a
            className="text-primary underline-offset-4 hover:underline"
            href="https://github.com/rakha-elctrnx/sekadar-tools/issues/new"
            target="_blank"
            rel="noopener noreferrer"
          >
            Report an issue
          </a>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              onShowReleaseNotes();
              onOpenChange(false);
            }}
          >
            Show Release Notes
          </Button>
          <Button onClick={() => onOpenChange(false)}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
