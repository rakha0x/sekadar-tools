import createDOMPurify from "dompurify";
import { Lexer, type Tokens } from "marked";
import { parse } from "yaml";
import {
  createSlugger,
  escapeHtml,
  inlineToText,
  isDiagramFence,
} from "./extensions";
import { prePassMath } from "./markdown";
import type { HeadingInfo, TocOptions } from "./render";

export type { HeadingInfo, TocOptions };

const FRONT_MATTER_RE = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/;

/** Extract YAML front matter. Returns body + optional table HTML. */
export function splitFrontMatter(text: string): {
  body: string;
  tableHtml: string | null;
} {
  const match = FRONT_MATTER_RE.exec(text);
  if (!match) return { body: text, tableHtml: null };
  const yamlText = match[1];
  let data: unknown;
  try {
    data = parse(yamlText);
  } catch {
    data = undefined;
  }
  if (data === null || data === undefined) {
    return { body: text, tableHtml: null };
  }
  if (typeof data !== "object" || Array.isArray(data)) {
    const fence = `\`\`\`yaml\n${yamlText}\n\`\`\`\n\n`;
    return { body: fence + text.slice(match[0].length), tableHtml: null };
  }
  const rows = Object.entries(data as Record<string, unknown>)
    .map(([key, value]) => {
      const rendered = Array.isArray(value)
        ? value.map((item) => String(item)).join(", ")
        : value === null || value === undefined
          ? ""
          : String(value);
      return `<tr><td>${escapeHtml(key)}</td><td>${escapeHtml(rendered)}</td></tr>`;
    })
    .join("");
  return {
    body: text.slice(match[0].length),
    tableHtml: `<table class="md-frontmatter"><tbody>${rows}</tbody></table>\n`,
  };
}

function offsetToLine(text: string, offset: number): number {
  let line = 1;
  const end = Math.min(offset, text.length);
  for (let i = 0; i < end; i += 1) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function isFrontMatterToken(
  preprocessed: string,
  offset: number,
  length: number
): boolean {
  const match = FRONT_MATTER_RE.exec(preprocessed);
  if (!match) return false;
  return offset + length <= match[0].length;
}

/**
 * Headings via marked.lexer (skips code blocks and front matter).
 * line = 1-based source line from accumulated raw offsets.
 */
export async function collectHeadings(text: string): Promise<HeadingInfo[]> {
  const preprocessed = prePassMath(text);
  const tokens = new Lexer().lex(preprocessed);
  const slugger = createSlugger();
  const headings: HeadingInfo[] = [];
  let cursor = 0;
  for (const token of tokens) {
    const raw: string =
      typeof (token as { raw?: unknown }).raw === "string"
        ? (token as unknown as { raw: string }).raw
        : "";
    if (
      token.type === "heading" &&
      !isFrontMatterToken(preprocessed, cursor, raw.length)
    ) {
      const heading = token as unknown as Tokens.Heading;
      const plain = inlineToText(
        heading as unknown as Tokens.Generic
      );
      headings.push({
        level: heading.depth as 1 | 2 | 3 | 4 | 5 | 6,
        text: plain,
        id: slugger(plain),
        line: offsetToLine(preprocessed, cursor),
      });
    }
    cursor += raw.length;
  }
  void isDiagramFence;
  return headings;
}

export function buildToc(text: string, o: TocOptions): string {
  const slugger = createSlugger();
  const min = Math.max(1, Math.min(6, o.minLevel));
  const max = Math.max(1, Math.min(6, o.maxLevel));
  const preprocessed = prePassMath(text);
  const tokens = new Lexer().lex(preprocessed);
  const items: HeadingInfo[] = [];
  let cursor = 0;
  for (const token of tokens) {
    const raw: string =
      typeof (token as { raw?: unknown }).raw === "string"
        ? (token as unknown as { raw: string }).raw
        : "";
    if (
      token.type === "heading" &&
      !isFrontMatterToken(preprocessed, cursor, raw.length)
    ) {
      const heading = token as unknown as Tokens.Heading;
      const plain = inlineToText(
        heading as unknown as Tokens.Generic
      );
      items.push({
        level: heading.depth as 1 | 2 | 3 | 4 | 5 | 6,
        text: plain,
        id: slugger(plain),
        line: offsetToLine(preprocessed, cursor),
      });
    }
    cursor += raw.length;
  }
  return buildTocFromHeadings(items, o);
}

export function buildTocFromHeadings(
  headings: HeadingInfo[],
  o: TocOptions
): string {
  const min = Math.max(1, Math.min(6, o.minLevel));
  const max = Math.max(1, Math.min(6, o.maxLevel));
  const items = headings.filter((h) => h.level >= min && h.level <= max);
  if (items.length === 0) return "";
  const lines: string[] = [];
  let prev: HeadingInfo["level"] = min as HeadingInfo["level"];
  items.forEach((heading, index) => {
    let level: HeadingInfo["level"] = heading.level;
    if (o.normalize) {
      const clamped = Math.min(prev + 1, level);
      level = (clamped < min ? min : clamped) as HeadingInfo["level"];
    }
    prev = level;
    const indent = "  ".repeat(Math.max(0, level - min));
    if (o.style === "numbered") {
      lines.push(`${indent}${index + 1}. [${heading.text}](#${heading.id})`);
    } else if (o.style === "plain") {
      lines.push(`${indent}${heading.text}`);
    } else {
      lines.push(`${indent}- [${heading.text}](#${heading.id})`);
    }
  });
  const body = lines.join("\n");
  if (o.collapsible) {
    return `<details><summary>Table of contents</summary>\n\n${body}\n</details>`;
  }
  return body;
}

export function sanitizeHtml(html: string): string {
  const purify = createDOMPurify();
  purify.addHook("afterSanitizeAttributes", (node) => {
    const element = node as Element;
    if (element.tagName === "A") {
      const href = element.getAttribute("href") ?? "";
      if (/^https?:/i.test(href)) {
        element.setAttribute("rel", "noopener noreferrer nofollow");
        element.setAttribute("target", "_blank");
      }
    }
    if (element.tagName === "VIDEO") {
      const src = element.getAttribute("src") ?? "";
      if (src !== "" && !/^https:/i.test(src)) {
        element.removeAttribute("src");
      }
    }
  });
  try {
    return purify.sanitize(html, {
      ADD_TAGS: ["video", "source", "details", "summary"],
      ADD_ATTR: [
        "controls",
        "target",
        "align",
        "start",
        "reversed",
        "data-footnote-ref",
        "data-footnote-backref",
      ],
      ALLOW_DATA_ATTR: false,
    }) as string;
  } finally {
    purify.removeHooks("afterSanitizeAttributes");
  }
}
