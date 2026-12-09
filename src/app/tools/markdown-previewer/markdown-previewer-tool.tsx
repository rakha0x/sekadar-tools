"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import {
  Download,
  Eye,
  FileText,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { marked } from "marked";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  WorkbenchShell,
  WorkbenchToolbar,
  WorkbenchPanel,
  WorkbenchCopyButton,
  Stat,
} from "@/components/workbench";

const sampleMarkdown = `# Markdown Previewer

Write your markdown on the left, and see the rendered output on the right.

## Features

- Live preview
- Copy markdown source
- Upload and download .md files

### Example Code

\`\`\`ts
function greet(name: string) {
  return \`Hello, \${name}!\`;
}
\`\`\`

> Clean, fast, and fully client-side.

Visit [SekadarTools](https://example.com) to explore more tools.
`;

function sanitizeRenderedHtml(html: string): string {
  if (typeof window === "undefined") {
    return html;
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");

  doc
    .querySelectorAll("script, style, iframe, object, embed, link, meta")
    .forEach((node) => node.remove());

  doc.querySelectorAll("*").forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const value = attr.value.trim().toLowerCase();

      if (name.startsWith("on")) {
        el.removeAttribute(attr.name);
        continue;
      }

      if ((name === "href" || name === "src") && value.startsWith("javascript:")) {
        el.removeAttribute(attr.name);
        continue;
      }
    }

    if (el.tagName.toLowerCase() === "a") {
      el.setAttribute("rel", "noopener noreferrer nofollow");
      el.setAttribute("target", "_blank");
    }
  });

  return doc.body.innerHTML;
}

export function MarkdownPreviewerTool() {
  const [markdown, setMarkdown] = useState(sampleMarkdown);

  const rawHtml = useMemo(() => {
    const source = markdown.trim().length > 0 ? markdown : "_Nothing to preview yet._";
    const parsed = marked.parse(source, {
      breaks: true,
      gfm: true,
    });
    return typeof parsed === "string" ? parsed : "";
  }, [markdown]);

  // Server and first client render share identical (unsanitized) HTML, so
  // hydration matches; the client upgrades to sanitized HTML right after.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const renderedHtml = mounted ? sanitizeRenderedHtml(rawHtml) : rawHtml;

  const handleClear = () => {
    setMarkdown("");
  };

  const handleLoadSample = () => {
    setMarkdown(sampleMarkdown);
  };

  const handleDownload = () => {
    if (!markdown.trim()) return;

    const blob = new Blob([markdown], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "markdown-preview.md";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = () => {
    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = ".md,.markdown,.txt";
    fileInput.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (evt) => {
        const text = String(evt.target?.result ?? "");
        setMarkdown(text);
      };
      reader.readAsText(file);
    };
    fileInput.click();
  };

  return (
    <WorkbenchShell
      title="Markdown Previewer"
      description="Write Markdown and see the rendered output in real-time"
      icon={FileText}
      badges={
        <>
          <Badge variant="secondary" className="gap-1">
            <ShieldCheck className="size-3" />
            100% client-side
          </Badge>
          <Stat label="Input" value={markdown.length.toLocaleString("en-US")} />
        </>
      }
      toolbar={
        <WorkbenchToolbar
          right={
            <>
              <Button
                variant="ghost"
                size="xs"
                onClick={handleLoadSample}
                className="h-6 gap-1 px-1.5 text-xs text-[#c5030c] hover:text-[#c5030c]"
              >
                <Sparkles className="size-3" />
                Load sample
              </Button>
              <span className="hidden h-4 w-px bg-border sm:block" aria-hidden />
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={handleFileUpload}
                title="Upload markdown file"
                aria-label="Upload markdown file"
              >
                <Upload className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={handleDownload}
                title="Download markdown"
                aria-label="Download markdown"
                disabled={!markdown.trim()}
              >
                <Download className="size-3.5" />
              </Button>
              <WorkbenchCopyButton
                text={markdown}
                label="markdown"
                className="border-transparent bg-transparent hover:bg-muted disabled:opacity-50"
              />
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={handleClear}
                title="Clear markdown"
                aria-label="Clear markdown"
                disabled={!markdown}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </>
          }
        />
      }
    >
      <div className="grid gap-3 xl:gap-4 lg:grid-cols-2 items-start">
        <WorkbenchPanel
          title="Markdown Input"
          meta={`${markdown.length.toLocaleString("en-US")} chars`}
        >
          <Textarea
            id="markdown-input"
            value={markdown}
            onChange={(e) => setMarkdown(e.target.value)}
            placeholder="Write markdown content here..."
            className="min-h-[220px] lg:min-h-[clamp(300px,44vh,500px)] resize-y font-mono text-sm leading-relaxed"
            spellCheck={false}
          />
        </WorkbenchPanel>

        <WorkbenchPanel
          title="Live Preview"
          actions={
            <Eye className="size-3.5 text-muted-foreground" aria-hidden />
          }
        >
          <div className="min-h-[220px] lg:min-h-[clamp(300px,44vh,500px)] rounded-md bg-background">
            <article
              className="text-sm leading-relaxed text-foreground [&_a]:text-[#c5030c] [&_a]:underline [&_blockquote]:border-l-4 [&_blockquote]:border-border [&_blockquote]:pl-3 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_h1]:mt-0 [&_h1]:text-2xl [&_h1]:font-semibold [&_h2]:mt-6 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:mt-5 [&_h3]:text-lg [&_h3]:font-semibold [&_hr]:my-4 [&_li]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-3 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_ul]:list-disc [&_ul]:pl-5"
              dangerouslySetInnerHTML={{ __html: renderedHtml }}
            />
          </div>
        </WorkbenchPanel>
      </div>
    </WorkbenchShell>
  );
}
