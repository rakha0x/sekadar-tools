import { Lexer, Marked, type Tokens } from "marked";
import type { VisualSettings } from "../types";

export interface ParsedHeading {
  level: 1 | 2 | 3 | 4 | 5 | 6;
  text: string;
  /** 1-based source line of the heading. */
  line: number;
}

export interface ParsedMarkdown {
  html: string;
  headings: ParsedHeading[];
  hasMath: boolean;
}

/**
 * Shared Marked factory for the main thread and the render worker.
 * Each caller builds its own `Marked` instance (never the global one).
 * DOMPurify sanitization always happens on the main thread (needs DOM),
 * so this module returns raw HTML plus heading/math metadata.
 */
export async function buildMarked(
  visual: VisualSettings
): Promise<Marked> {
  const { default: markedFootnote } = await import("marked-footnote");
  const { default: markedAlert } = await import("marked-alert");
  const { markedHighlight } = await import("marked-highlight");
  const { default: markedKatex } = await import("marked-katex-extension");
  const hljsModule = await import("highlight.js/lib/common");
  const hljs = hljsModule.default;
  const {
    emojiExtension,
    formattingExtensions,
    definitionListExtension,
    isDiagramFence,
    escapeHtml,
  } = await import("./extensions");

  const md = new Marked({ gfm: true, breaks: false });

  md.use(
    markedFootnote() as never,
    markedAlert() as never,
    markedHighlight({
      emptyLangClass: "hljs",
      langPrefix: "hljs language-",
      highlight(code: string, lang: string) {
        if (isDiagramFence(lang ?? "")) {
          return escapeHtml(code);
        }
        const known = hljs.getLanguage(lang);
        if (!known) return escapeHtml(code);
        return hljs.highlight(code, { language: lang }).value;
      },
    }) as never,
    markedKatex({
      throwOnError: false,
      nonStandard: true,
    }) as never
  );

  md.use(emojiExtension(visual.emojiSkinTone) as never);
  md.use(formattingExtensions() as never);
  md.use(definitionListExtension() as never);

  return md;
}

/** \(…\) → $…$, \[…\] → $$…$$, ```math fences → $$…$$ blocks. */
export function prePassMath(text: string): string {
  const lines = text.split("\n");
  const out: string[] = [];
  let inMathFence = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!inMathFence && /^```math\s*$/.test(trimmed)) {
      inMathFence = true;
      out.push("$$");
      continue;
    }
    if (inMathFence && /^```\s*$/.test(trimmed)) {
      inMathFence = false;
      out.push("$$");
      continue;
    }
    out.push(line);
  }
  const joined = out.join("\n");
  return joined
    .replace(/\\\(([\s\S]+?)\\\)/g, (_full, inner: string) => `$${inner}$`)
    .replace(/\\\[([\s\S]+?)\\\]/g, (_full, inner: string) => `$$${inner}$$`);
}

const HAS_MATH_RE = /\$\$/;

function offsetToLine(text: string, offset: number): number {
  let line = 1;
  const end = Math.min(offset, text.length);
  for (let i = 0; i < end; i += 1) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

/** Parse without sanitizing (worker-safe: no DOM access). */
export async function parseMarkdownRaw(
  text: string,
  visual: VisualSettings
): Promise<ParsedMarkdown> {
  const md = await buildMarked(visual);
  const preprocessed = prePassMath(text);
  const tokens = new Lexer().lex(preprocessed);
  // Locate each top-level token's start offset by scanning raw lengths in
  // order — the lexer emits raws that concatenate to the source.
  let cursor = 0;
  const headings: ParsedHeading[] = [];
  for (const token of tokens) {
    const raw: string = typeof token.raw === "string" ? token.raw : "";
    if (token.type === "heading") {
      const heading = token as Tokens.Heading;
      headings.push({
        level: heading.depth as 1 | 2 | 3 | 4 | 5 | 6,
        text: heading.text.replace(/<[^>]*>/g, ""),
        line: offsetToLine(preprocessed, cursor),
      });
    }
    cursor += raw.length;
  }
  const html = (await md.parse(preprocessed)) as string;
  const hasMath = HAS_MATH_RE.test(text) || /```math/.test(text);
  return { html, headings, hasMath };
}
