import type { VisualSettings } from "../_lib/types";

/**
 * Single source of preview CSS for the live preview AND HTML export.
 * GitHub-like typography via CSS variables for light/dark; hljs token
 * colours come from CODE_THEMES (custom vars, not highlight.js css files).
 */
export const CODE_THEMES: Record<
  VisualSettings["codeTheme"],
  { light: Record<string, string>; dark: Record<string, string> }
> = {
  github: {
    light: {
      keyword: "#cf222e",
      string: "#0a3069",
      comment: "#59636e",
      title: "#6639ba",
      number: "#0550ae",
      built_in: "#6639ba",
      attr: "#0550ae",
    },
    dark: {
      keyword: "#ff7b72",
      string: "#a5d6ff",
      comment: "#8b949e",
      title: "#d2a8ff",
      number: "#79c0ff",
      built_in: "#d2a8ff",
      attr: "#79c0ff",
    },
  },
  monokai: {
    light: { keyword: "#f92672", string: "#e6db74", comment: "#75715e", title: "#a6e22e", number: "#ae81ff", built_in: "#66d9ef", attr: "#a6e22e" },
    dark: { keyword: "#f92672", string: "#e6db74", comment: "#75715e", title: "#a6e22e", number: "#ae81ff", built_in: "#66d9ef", attr: "#a6e22e" },
  },
  "atom-one": {
    light: { keyword: "#a626a4", string: "#50a14f", comment: "#a0a1a7", title: "#4078f2", number: "#986801", built_in: "#4078f2", attr: "#986801" },
    dark: { keyword: "#c678dd", string: "#98c379", comment: "#5c6370", title: "#61afef", number: "#d19a66", built_in: "#61afef", attr: "#d19a66" },
  },
  dracula: {
    light: { keyword: "#ff79c6", string: "#f1fa8c", comment: "#6272a4", title: "#50fa7b", number: "#bd93f9", built_in: "#8be9fd", attr: "#50fa7b" },
    dark: { keyword: "#ff79c6", string: "#f1fa8c", comment: "#6272a4", title: "#50fa7b", number: "#bd93f9", built_in: "#8be9fd", attr: "#50fa7b" },
  },
  solarized: {
    light: { keyword: "#859900", string: "#2aa198", comment: "#93a1a1", title: "#268bd2", number: "#d33682", built_in: "#268bd2", attr: "#d33682" },
    dark: { keyword: "#859900", string: "#2aa198", comment: "#586e75", title: "#268bd2", number: "#d33682", built_in: "#b58900", attr: "#d33682" },
  },
  nord: {
    light: { keyword: "#81a1c1", string: "#a3be8c", comment: "#616e88", title: "#88c0d0", number: "#b48ead", built_in: "#88c0d0", attr: "#b48ead" },
    dark: { keyword: "#81a1c1", string: "#a3be8c", comment: "#616e88", title: "#88c0d0", number: "#b48ead", built_in: "#8fbcbb", attr: "#b48ead" },
  },
};

export function previewCss(visual: VisualSettings): string {
  const theme = CODE_THEMES[visual.codeTheme];
  const tokenRules = (colors: Record<string, string>, scope: string) =>
    Object.entries(colors)
      .map(([token, color]) => `${scope} .hljs-${token} { color: ${color}; }`)
      .join("\n");
  const mathSerif =
    visual.mathFont === "serif"
      ? ".md-preview .katex .mathnormal, .md-preview .katex .mathit, .md-preview .katex .mathrm, .md-preview .katex .textit, .md-preview .katex .mord { font-family: var(--font-aleo), Georgia, serif; }"
      : "";
  return `
.md-preview {
  font-size: 15.5px;
  line-height: 1.75;
  color: var(--foreground);
  overflow-wrap: anywhere;
}
.md-preview > * {
  content-visibility: auto;
  contain-intrinsic-size: auto 600px;
}
.md-preview > *:first-child { margin-top: 0; }
.md-preview > *:last-child { margin-bottom: 0; }

.md-preview h1,
.md-preview h2,
.md-preview h3,
.md-preview h4,
.md-preview h5,
.md-preview h6 {
  font-family: var(--font-serif), Georgia, serif;
  font-weight: 600;
  letter-spacing: -0.015em;
  line-height: 1.3;
  margin-top: 1.6em;
  margin-bottom: 0.6em;
  scroll-margin-top: 1.5rem;
}
.md-preview h1 {
  font-size: 1.85rem;
  padding-bottom: 0.35em;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 80%, transparent);
  margin-top: 0.25em;
  margin-bottom: 0.85em;
}
.md-preview h2 {
  font-size: 1.4rem;
  padding-bottom: 0.3em;
  border-bottom: 1px solid color-mix(in srgb, var(--border) 70%, transparent);
}
.md-preview h3 { font-size: 1.15rem; }
.md-preview h4 { font-size: 1rem; }
.md-preview h5,
.md-preview h6 {
  font-size: 0.9rem;
  color: var(--muted-foreground);
}

.md-preview p { margin: 0.85em 0; }

.md-preview ul {
  list-style-type: disc;
  padding-left: 1.6em;
  margin: 0.85em 0;
}
.md-preview ol {
  list-style-type: decimal;
  padding-left: 1.6em;
  margin: 0.85em 0;
}
.md-preview ul ul,
.md-preview ul ol,
.md-preview ol ul,
.md-preview ol ol {
  margin: 0.35em 0;
}
.md-preview li { margin: 0.3em 0; }
.md-preview li > input[type="checkbox"] {
  accent-color: #c5030c;
  margin-right: 0.45em;
  vertical-align: middle;
}
.md-preview li:has(> input[type="checkbox"]) {
  list-style: none;
  margin-left: -1.25em;
}

.md-preview a {
  color: #c5030c;
  text-decoration: underline;
  text-underline-offset: 3px;
  text-decoration-color: color-mix(in srgb, #c5030c 40%, transparent);
  transition: text-decoration-color 150ms ease;
}
.md-preview a:hover {
  text-decoration-color: #c5030c;
}
[data-theme="dark"] .md-preview a {
  color: #ff6b6b;
  text-decoration-color: color-mix(in srgb, #ff6b6b 45%, transparent);
}
[data-theme="dark"] .md-preview a:hover {
  text-decoration-color: #ff6b6b;
}

.md-preview code {
  font-family: var(--font-jetbrains-mono), monospace;
}
.md-preview :not(pre) > code {
  font-size: 0.85em;
  padding: 0.15em 0.4em;
  border-radius: 5px;
  background: color-mix(in srgb, var(--muted) 80%, transparent);
  border: 1px solid color-mix(in srgb, var(--border) 70%, transparent);
}
.md-preview pre {
  margin: 1.25em 0;
  border-radius: 10px;
  padding: 14px 16px;
  overflow: auto;
  background: color-mix(in srgb, var(--muted) 55%, transparent);
  border: 1px solid color-mix(in srgb, var(--border) 75%, transparent);
  line-height: 1.6;
}
.md-preview pre code {
  background: transparent;
  border: none;
  padding: 0;
  font-size: 0.85rem;
}

.md-preview table {
  width: max-content;
  max-width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  display: block;
  overflow-x: auto;
  margin: 1.25em 0;
  border-radius: 8px;
  border: 1px solid var(--border);
}
.md-preview th,
.md-preview td {
  border-bottom: 1px solid color-mix(in srgb, var(--border) 75%, transparent);
  border-right: 1px solid color-mix(in srgb, var(--border) 75%, transparent);
  padding: 8px 14px;
}
.md-preview th:last-child,
.md-preview td:last-child { border-right: none; }
.md-preview tr:last-child td { border-bottom: none; }
.md-preview th {
  background: color-mix(in srgb, var(--muted) 55%, transparent);
  font-weight: 600;
  text-align: left;
}
.md-preview tbody tr:hover {
  background: color-mix(in srgb, var(--muted) 25%, transparent);
}

.md-preview blockquote {
  border-left: 3px solid color-mix(in srgb, var(--foreground) 28%, transparent);
  background: color-mix(in srgb, var(--muted) 35%, transparent);
  border-radius: 0 8px 8px 0;
  margin: 1.15em 0;
  padding: 0.65em 1.1em;
  color: var(--muted-foreground);
}
.md-preview blockquote > p:first-child { margin-top: 0; }
.md-preview blockquote > p:last-child { margin-bottom: 0; }

.md-preview hr {
  border: none;
  border-top: 1px solid var(--border);
  margin: 2em 0;
}

.md-preview img,
.md-preview video {
  max-width: 100%;
  height: auto;
  border-radius: 8px;
  margin: 1em 0;
}

.md-preview .markdown-alert {
  margin: 1.15em 0;
  padding: 0.75em 1.05em;
  border-left: 3px solid var(--border);
  border-radius: 0 8px 8px 0;
  background: color-mix(in srgb, var(--muted) 35%, transparent);
}
.md-preview .markdown-alert > p:last-child { margin-bottom: 0; }
.md-preview .markdown-alert-title {
  display: flex;
  align-items: center;
  gap: 0.45em;
  font-weight: 600;
  font-size: 0.9em;
  margin-bottom: 0.35em;
}
.md-preview .markdown-alert-note { border-left-color: #3b82f6; }
.md-preview .markdown-alert-note .markdown-alert-title { color: #3b82f6; }
.md-preview .markdown-alert-tip { border-left-color: #10b981; }
.md-preview .markdown-alert-tip .markdown-alert-title { color: #10b981; }
.md-preview .markdown-alert-important { border-left-color: #8b5cf6; }
.md-preview .markdown-alert-important .markdown-alert-title { color: #8b5cf6; }
.md-preview .markdown-alert-warning { border-left-color: #f59e0b; }
.md-preview .markdown-alert-warning .markdown-alert-title { color: #f59e0b; }
.md-preview .markdown-alert-caution { border-left-color: #ef4444; }
.md-preview .markdown-alert-caution .markdown-alert-title { color: #ef4444; }

[data-theme="light"] .md-preview { color-scheme: light; }
[data-theme="dark"] .md-preview { color-scheme: dark; }
${tokenRules(theme.light, '[data-theme="light"]')}
${tokenRules(theme.dark, '[data-theme="dark"]')}
${mathSerif}
::highlight(md-find) { background: color-mix(in srgb, var(--accent) 40%, transparent); }
::highlight(md-comment) { background: color-mix(in srgb, #3b82f6 25%, transparent); }
::highlight(md-comment-active) { background: color-mix(in srgb, #3b82f6 45%, transparent); }
`;
}
