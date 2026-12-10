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
.md-preview { font-size: 15px; line-height: 1.7; overflow-wrap: anywhere; }
.md-preview > * { content-visibility: auto; contain-intrinsic-size: auto 600px; }
.md-preview h1, .md-preview h2 { border-bottom: 1px solid var(--border); padding-bottom: 0.3em; }
.md-preview pre { border-radius: 8px; padding: 12px; overflow: auto; background: color-mix(in srgb, var(--muted) 60%, transparent); }
.md-preview code { font-family: var(--font-jetbrains-mono), monospace; font-size: 0.9em; }
.md-preview table { border-collapse: collapse; display: block; overflow: auto; }
.md-preview th, .md-preview td { border: 1px solid var(--border); padding: 6px 12px; }
.md-preview blockquote { border-left: 3px solid var(--border); margin: 0; padding: 0 1em; color: var(--muted-foreground); }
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
