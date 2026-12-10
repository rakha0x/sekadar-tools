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
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading Markdown editor">
      <div className="h-14 animate-pulse rounded-xl bg-muted" />
      <div className="h-[480px] animate-pulse rounded-xl bg-muted" />
    </div>
  );
}

export function MarkdownTool() {
  return <Workspace />;
}
