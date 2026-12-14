"use client";

import dynamic from "next/dynamic";

const Workspace = dynamic(
  () => import("./_components/workspace").then((m) => m.Workspace),
  {
    ssr: false,
    loading: () => <WorkspaceSkeleton />,
  }
);

function WorkspaceSkeleton() {
  return (
    <div
      className="flex flex-col gap-3"
      aria-busy="true"
      aria-label="Loading Markdown editor"
    >
      <div className="h-[58px] animate-pulse rounded-xl border border-border/70 bg-card" />
      <div className="flex h-[calc(100dvh-10.25rem)] min-h-[540px] overflow-hidden rounded-xl border border-border/70 bg-background shadow-sm">
        <div className="hidden w-[252px] shrink-0 flex-col gap-3 border-r border-border/60 bg-muted/20 p-3 lg:flex">
          <div className="h-7 animate-pulse rounded-md bg-muted" />
          <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
          <div className="h-4 w-4/5 animate-pulse rounded bg-muted" />
          <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="h-10 shrink-0 animate-pulse border-b border-border/60 bg-muted/25" />
          <div className="h-10 shrink-0 animate-pulse border-b border-border/60 bg-card/60" />
          <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-border/60 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            <div className="flex flex-col gap-2.5 p-4">
              <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
              <div className="h-3.5 w-5/6 animate-pulse rounded bg-muted/80" />
              <div className="h-3.5 w-3/4 animate-pulse rounded bg-muted/80" />
              <div className="h-3.5 w-2/3 animate-pulse rounded bg-muted/80" />
            </div>
            <div className="hidden flex-col gap-3 p-6 lg:flex">
              <div className="h-6 w-1/2 animate-pulse rounded bg-muted" />
              <div className="h-3.5 w-full animate-pulse rounded bg-muted/80" />
              <div className="h-3.5 w-4/5 animate-pulse rounded bg-muted/80" />
            </div>
          </div>
          <div className="h-8 shrink-0 animate-pulse border-t border-border/60 bg-muted/25" />
        </div>
      </div>
    </div>
  );
}

export function MarkdownTool() {
  return <Workspace />;
}
