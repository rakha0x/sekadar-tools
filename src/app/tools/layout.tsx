import type { ReactNode } from "react";

interface ToolsLayoutProps {
  children: ReactNode;
}

export default function ToolsLayout({ children }: ToolsLayoutProps) {
  return <div className="w-full px-3 py-4 sm:px-4 lg:px-6 lg:py-5">{children}</div>;
}
