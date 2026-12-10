import type { Tokens } from "marked";
import { findEmoji } from "../emoji/catalog";

/** Fences handled by slice D diagram renderers (never syntax-highlighted). */
export const DIAGRAM_FENCE_TABLE: Record<string, true> = {
  mermaid: true,
  plantuml: true,
  d2: true,
  graphviz: true,
  dot: true,
  "vega-lite": true,
  vegalite: true,
  wavedrom: true,
  markmap: true,
  geojson: true,
  topojson: true,
  stl: true,
  abc: true,
  math: true,
};

export function isDiagramFence(lang: string): boolean {
  return DIAGRAM_FENCE_TABLE[lang.toLowerCase()] === true;
}

export type Slugger = (text: string) => string;

export function createSlugger(): Slugger {
  const seen = new Map<string, number>();
  return (text: string) => {
    let slug = text
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, "")
      .trim()
      .replace(/[\s]+/g, "-")
      .replace(/-+/g, "-");
    if (slug === "") slug = "section";
    const count = seen.get(slug) ?? 0;
    seen.set(slug, count + 1);
    return count === 0 ? slug : `${slug}-${count}`;
  };
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function inlineToText(token: Tokens.Generic): string {
  const maybe = token as Partial<Tokens.Text> & Tokens.Generic;
  if (Array.isArray(maybe.tokens)) {
    return maybe.tokens.map(inlineToText).join("");
  }
  return typeof maybe.text === "string" ? maybe.text : "";
}

/** Tone 0 = none, 1..5 = U+1F3FB..U+1F3FF. ZWJ sequences unchanged. */
export function applySkinTone(emoji: string, tone: number): string {
  if (tone < 1 || tone > 5) return emoji;
  if (emoji.includes("\u200d")) return emoji;
  return emoji + String.fromCodePoint(0x1f3fb + (tone - 1));
}

interface InlineTextToken {
  type: string;
  raw: string;
  text: string;
}

interface RendererThis {
  parser: { parseInline(tokens: Tokens.Generic[]): string };
}
export function emojiExtension(tone: number) {
  return {
    extensions: [
      {
        name: "mdEmoji",
        level: "inline",
        start(src: string): number | undefined {
          const index = src.indexOf(":");
          return index === -1 ? undefined : index;
        },
        tokenizer(src: string): InlineTextToken | undefined {
          const match = /^:([a-z0-9_+-]+):/.exec(src);
          if (!match) return undefined;
          const entry = findEmoji(match[1]);
          if (!entry) return undefined;
          return {
            type: "mdEmoji",
            raw: match[0],
            text: applySkinTone(entry.emoji, tone),
          };
        },
        renderer(token: InlineTextToken): string {
          return escapeHtml(token.text);
        },
      },
    ],
  };
}

export function formattingExtensions() {
  return {
    extensions: [
      {
        name: "mdSup",
        level: "inline",
        start(src: string): number | undefined {
          const index = src.indexOf("^");
          return index === -1 ? undefined : index;
        },
        tokenizer(src: string): InlineTextToken | undefined {
          const match = /^\^([^^ \n][^^ \n][^^ \n]*?)\^/.exec(src);
          if (!match) return undefined;
          return { type: "mdSup", raw: match[0], text: match[1] };
        },
        renderer(token: InlineTextToken): string {
          return `<sup>${escapeHtml(token.text)}</sup>`;
        },
      },
      {
        name: "mdSub",
        level: "inline",
        start(src: string): number | undefined {
          const index = src.indexOf("~");
          return index === -1 ? undefined : index;
        },
        tokenizer(src: string): InlineTextToken | undefined {
          // Single tilde only: never steal ~~strikethrough~~ openings.
          if (src.startsWith("~~")) return undefined;
          const match = /^~([^~ \n][^~ \n]*?)~(?!~)/.exec(src);
          if (!match) return undefined;
          return { type: "mdSub", raw: match[0], text: match[1] };
        },
        renderer(token: InlineTextToken): string {
          return `<sub>${escapeHtml(token.text)}</sub>`;
        },
      },
      {
        name: "mdMark",
        level: "inline",
        start(src: string): number | undefined {
          const index = src.indexOf("==");
          return index === -1 ? undefined : index;
        },
        tokenizer(src: string): InlineTextToken | undefined {
          const match = /^==([^= \n][^=\n]*?[^= \n]|[^= \n])==/.exec(src);
          if (!match) return undefined;
          return { type: "mdMark", raw: match[0], text: match[1] };
        },
        renderer(token: InlineTextToken): string {
          return `<mark>${escapeHtml(token.text)}</mark>`;
        },
      },
    ],
  };
}

interface DeflistToken {
  type: string;
  raw: string;
  term: string;
  defs: string[];
}

export function definitionListExtension() {
  return {
    extensions: [
      {
        name: "mdDeflist",
        level: "block",
        start(src: string): number | undefined {
          const match = /\n:[ \t]/.exec(src);
          return match ? match.index : undefined;
        },
        tokenizer(src: string): DeflistToken | undefined {
          const match = /^([^\n]+)\n((?::[ \t][^\n]*(?:\n|$))+)/.exec(src);
          if (!match) return undefined;
          const defs = match[2]
            .split("\n")
            .map((line) => line.replace(/^:[ \t]?/, "").trim())
            .filter((line) => line.length > 0);
          if (defs.length === 0) return undefined;
          return {
            type: "mdDeflist",
            raw: match[0],
            term: match[1].trim(),
            defs,
          };
        },
        renderer(token: DeflistToken): string {
          const term = escapeHtml(token.term);
          const defs = token.defs
            .map((d) => `<dd>${escapeHtml(d)}</dd>`)
            .join("");
          return `<dl><dt>${term}</dt>${defs}</dl>\n`;
        },
      },
    ],
  };
}

/** Convert \(…\) → $…$, \[…\] → $$…$$, and ```math fences → $$…$$ blocks. */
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
