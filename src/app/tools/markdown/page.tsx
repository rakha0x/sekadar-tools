import type { Metadata } from "next";
import { MarkdownTool } from "./markdown-tool";

export const metadata: Metadata = {
  title: "Markdown",
  description:
    "Local-first Markdown editor with live preview, GitHub-flavored Markdown, math, diagrams, export, and sharing. Runs in your browser.",
};

export default function MarkdownPage() {
  return <MarkdownTool />;
}
