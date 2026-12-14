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
  const actions = [
    {
      title: "Open from device",
      description: "Load a local .md or .txt file",
      icon: Upload,
      onClick: onOpenFile,
    },
    {
      title: "Import from GitHub",
      description: "Fetch a README or repo file",
      icon: FolderGit2,
      onClick: onImportGithub,
    },
    {
      title: "Welcome template",
      description: "Explore Markdown & diagram features",
      icon: Sparkles,
      onClick: onWelcome,
    },
    {
      title: "Browse Explorer",
      description: "Open your local workspace tree",
      icon: FolderOpen,
      onClick: onExplore,
    },
  ];

  return (
    <div className="flex h-full items-center justify-center p-6 sm:p-10">
      <div className="flex w-full max-w-lg flex-col items-center text-center">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-[#c5030c] shadow-md shadow-[#c5030c]/20">
          <FileText className="size-6 text-white" />
        </div>
        <h2 className="mt-4 font-serif text-xl font-semibold tracking-tight">
          No document open
        </h2>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Create a fresh Markdown document or pick up where you left off.
        </p>

        <Button onClick={onNew} className="mt-6 gap-2 px-5">
          <Plus className="size-4" />
          <span>New document</span>
          <kbd className="ml-1 rounded bg-primary-foreground/15 px-1.5 py-0.5 font-mono text-[10px]">
            ⌘N
          </kbd>
        </Button>

        <div className="mt-6 grid w-full grid-cols-1 gap-2.5 text-left sm:grid-cols-2">
          {actions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.title}
                type="button"
                onClick={action.onClick}
                className="group flex items-start gap-3 rounded-xl border border-border/60 bg-card/40 p-3.5 transition-all hover:border-foreground/20 hover:bg-muted/40"
              >
                <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-background text-muted-foreground transition-colors group-hover:text-foreground">
                  <Icon className="size-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-foreground">{action.title}</div>
                  <div className="mt-0.5 text-[11px] text-muted-foreground">
                    {action.description}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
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