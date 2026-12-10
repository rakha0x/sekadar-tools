"use client";

import { useEffect, useState } from "react";
import { FileText, FolderOpen, FolderGit2, Plus, Sparkles, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";

export function QuickStart({
  onNew,
  onOpenFile,
  onImportGithub,
  onWelcome,
  onExplore,
}: {
  onNew(): void;
  onOpenFile(): void;
  onImportGithub(): void;
  onWelcome(): void;
  onExplore(): void;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
      <div className="flex size-12 items-center justify-center rounded-xl bg-[#c5030c] shadow-sm shadow-[#c5030c]/20">
        <FileText className="size-6 text-white" />
      </div>
      <div>
        <h2 className="text-base font-semibold">No document open</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Create a document or import existing Markdown to get started.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button onClick={onNew}>
          <Plus className="size-4" /> New document
        </Button>
        <Button variant="outline" onClick={onOpenFile}>
          <Upload className="size-4" /> Open from device
        </Button>
        <Button variant="outline" onClick={onImportGithub}>
          <FolderGit2 className="size-4" /> Import from GitHub
        </Button>
        <Button variant="outline" onClick={onWelcome}>
          <Sparkles className="size-4" /> Welcome template
        </Button>
        <Button variant="ghost" onClick={onExplore}>
          <FolderOpen className="size-4" /> Open Explorer
        </Button>
      </div>
    </div>
  );
}

export function ReleaseNotesTab({ onBackToTop }: { onBackToTop(): void }) {
  const [atTop, setAtTop] = useState(true);
  useEffect(() => {
    const onScroll = () => setAtTop(window.scrollY < 40);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <div className="relative">
      {!atTop ? (
        <div className="sticky top-0 flex justify-end p-2">
          <Button size="xs" variant="outline" onClick={onBackToTop}>
            Back to top
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function useReleaseNotesSeen(): string | null {
  const [seen] = useState<string | null>(() => {
    try {
      return typeof window === "undefined" ? null : window.localStorage.getItem("md.seenReleaseNotes");
    } catch {
      return null;
    }
  });
  return seen;
}
