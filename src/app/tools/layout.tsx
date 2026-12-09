import type { ReactNode } from "react";

interface ToolsLayoutProps {
  children: ReactNode;
}

export default function ToolsLayout({ children }: ToolsLayoutProps) {
  return <div className="w-full px-4 py-4 sm:px-6 lg:px-8">{children}</div>;
}
