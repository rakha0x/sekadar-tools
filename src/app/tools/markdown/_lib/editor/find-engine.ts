import { lexer, type Token } from "marked";

export type FindScope = "all" | "heading" | "code" | "mermaid" | "math";

export interface FindQuery {
  find: string;
  caseSensitive: boolean;
  wholeWord: boolean;
  regex: boolean;
  selection?: [number, number] | null;
  scope: FindScope;
}

export interface FindMatch {
  from: number;
  to: number;
}

export interface ReplaceOptions {
  regex?: boolean;
  preserveCase?: boolean;
}

export interface ReplaceResult {
  text: string;
  error?: string;
}

export interface DiffRow {
  line: number;
  before: string;
  after: string;
}

export interface TextMatcher {
  valid: boolean;
  find(text: string): FindMatch[];
  expand(matched: string, replacement: string): string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function tryCompile(body: string, flags: string): RegExp | null {
  try {
    return new RegExp(body, flags + "u");
  } catch {
    /* fall through to a non-unicode compile */
  }
  try {
    return new RegExp(body, flags);
  } catch {
    return null;
  }
}

const WORD_CLASS_UNICODE = "[\\p{L}\\p{N}_]";
const WORD_CLASS_ASCII = "[A-Za-z0-9_]";

export function compileMatcher(
  q: Pick<FindQuery, "find" | "caseSensitive" | "wholeWord" | "regex">
): TextMatcher {
  const source = q.regex ? q.find : escapeRegExp(q.find);
  const hasSource = source.length > 0;
  const flags = "g" + (q.caseSensitive ? "" : "i");

  let re: RegExp | null = null;
  if (hasSource) {
    if (q.wholeWord) {
      re =
        tryCompile(
          `(?<!${WORD_CLASS_UNICODE})(?:${source})(?!${WORD_CLASS_UNICODE})`,
          flags
        ) ??
        tryCompile(
          `(?<!${WORD_CLASS_ASCII})(?:${source})(?!${WORD_CLASS_ASCII})`,
          flags
        );
    } else {
      re = tryCompile(source, flags);
    }
  }

  return {
    valid: hasSource ? re !== null : true,
    find(text: string): FindMatch[] {
      const out: FindMatch[] = [];
      if (!re) return out;
      re.lastIndex = 0;
      let match: RegExpExecArray | null;
      let guard = 0;
      while ((match = re.exec(text))) {
        if (match[0].length === 0) {
          re.lastIndex += 1;
        } else {
          out.push({ from: match.index, to: match.index + match[0].length });
        }
        if (++guard > 200000) break;
      }
      return out;
    },
    expand(matched: string, replacement: string): string {
      if (!q.regex || !hasSource) return replacement;
      const single = tryCompile(`^(?:${source})$`, q.caseSensitive ? "" : "i");
      if (!single) return replacement;
      return matched.replace(single, replacement);
    },
  };
}

function mathRanges(text: string): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  const re = /\$\$[\s\S]*?\$\$/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    out.push({ from: match.index, to: match.index + match[0].length });
  }
  return out;
}

function fenceLanguage(token: Token): string {
  if (token.type !== "code") return "";
  const lang: unknown = token.lang;
  return typeof lang === "string"
    ? lang.trim().split(/\s+/)[0].toLowerCase()
    : "";
}

function collectTokens(
  tokens: Token[],
  scope: FindScope,
  base: number,
  out: { from: number; to: number }[]
): void {
  let offset = base;
  for (const token of tokens) {
    const from = offset;
    const to = offset + token.raw.length;
    if (scope === "heading" && token.type === "heading") {
      out.push({ from, to });
    } else if (token.type === "code") {
      const lang = fenceLanguage(token);
      if (scope === "mermaid" && lang === "mermaid") out.push({ from, to });
      else if (scope === "code" && lang !== "mermaid") out.push({ from, to });
      else if (scope === "math" && lang === "math") out.push({ from, to });
    }
    offset = to;
  }
}

/** Ranges of the document covered by a scope, in source offsets. */
export function scopeRanges(
  text: string,
  scope: FindScope
): { from: number; to: number }[] {
  if (scope === "all") return [{ from: 0, to: text.length }];
  const ranges: { from: number; to: number }[] = [];
  try {
    collectTokens(lexer(text), scope, 0, ranges);
  } catch {
    // A malformed document must not break search; fall back to no ranges.
  }
  if (scope === "math") ranges.push(...mathRanges(text));
  ranges.sort((a, b) => a.from - b.from);
  return ranges.filter((r) => r.to > r.from);
}

export function findAll(text: string, q: FindQuery): FindMatch[] {
  const matcher = compileMatcher(q);
  if (!matcher.valid) return [];

  let ranges = scopeRanges(text, q.scope);
  if (q.selection) {
    const [a, b] = q.selection;
    ranges = ranges
      .map((r) => ({ from: Math.max(r.from, a), to: Math.min(r.to, b) }))
      .filter((r) => r.to > r.from);
  }

  const out: FindMatch[] = [];
  for (const range of ranges) {
    const slice = text.slice(range.from, range.to);
    for (const match of matcher.find(slice)) {
      out.push({ from: range.from + match.from, to: range.from + match.to });
    }
  }
  out.sort((a, b) => a.from - b.from);

  const seen = new Set<string>();
  return out.filter((match) => {
    const key = `${match.from}:${match.to}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function applyCase(matched: string, replacement: string): string {
  if (!replacement) return replacement;
  const upper = matched.toUpperCase();
  const lower = matched.toLowerCase();
  if (matched === upper && matched !== lower) return replacement.toUpperCase();
  if (matched === lower) return replacement.toLowerCase();
  if (
    matched[0] === upper[0] &&
    matched.slice(1) === matched.slice(1).toLowerCase()
  ) {
    return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

function countMatches(text: string, pattern: RegExp): number {
  const flags = pattern.flags.includes("g")
    ? pattern.flags
    : pattern.flags + "g";
  let re: RegExp;
  try {
    re = new RegExp(pattern.source, flags);
  } catch {
    return 0;
  }
  let count = 0;
  let match: RegExpExecArray | null;
  let guard = 0;
  while ((match = re.exec(text))) {
    count += 1;
    if (match[0].length === 0) re.lastIndex += 1;
    if (++guard > 200000) break;
  }
  return count;
}

function delimiterStats(
  text: string,
  scope: FindScope
): { dollars: number; mermaid: number } {
  let dollars = 0;
  let mermaid = 0;
  for (const range of scopeRanges(text, scope)) {
    const slice = text.slice(range.from, range.to);
    dollars += countMatches(slice, /\$\$/g);
    mermaid += countMatches(slice, /```mermaid\b/g);
  }
  return { dollars, mermaid };
}

/**
 * Reject a replacement that would change the number of `$$` delimiters or a
 * mermaid fence opener inside the touched scope. Returns a message or null.
 */
export function scopeGuard(
  before: string,
  after: string,
  scope: FindScope
): string | null {
  const a = delimiterStats(before, scope);
  const b = delimiterStats(after, scope);
  if (a.dollars !== b.dollars || a.mermaid !== b.mermaid) {
    return "Replacement would break a math or Mermaid block";
  }
  return null;
}

export function replaceAll(
  text: string,
  q: FindQuery,
  matches: FindMatch[],
  replacement: string,
  options: ReplaceOptions = {}
): ReplaceResult {
  if (matches.length === 0) return { text };
  const matcher = compileMatcher(q);
  if (!matcher.valid) return { text, error: "Invalid search pattern" };

  const ordered = [...matches].sort((a, b) => b.from - a.from);
  let next = text;
  for (const match of ordered) {
    const matched = text.slice(match.from, match.to);
    const expanded = matcher.expand(matched, replacement);
    const value = options.preserveCase
      ? applyCase(matched, expanded)
      : expanded;
    next = next.slice(0, match.from) + value + next.slice(match.to);
  }

  const guard = scopeGuard(text, next, q.scope);
  if (guard) return { text, error: guard };
  return { text: next };
}

export function replaceOne(
  text: string,
  q: FindQuery,
  match: FindMatch,
  replacement: string,
  options: ReplaceOptions = {}
): ReplaceResult {
  return replaceAll(text, q, [match], replacement, options);
}

export function buildDiffPreview(
  text: string,
  q: FindQuery,
  matches: FindMatch[],
  replacement: string,
  options: ReplaceOptions = {}
): DiffRow[] {
  const matcher = compileMatcher(q);
  const rows: DiffRow[] = [];

  const lineOffsets = [0];
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) lineOffsets.push(i + 1);
  }
  const lineOf = (pos: number): number => {
    let lo = 0;
    let hi = lineOffsets.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (lineOffsets[mid] <= pos) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };

  for (const match of matches) {
    const li = lineOf(match.from);
    const lineStart = lineOffsets[li];
    const lineEnd =
      li + 1 < lineOffsets.length ? lineOffsets[li + 1] - 1 : text.length;
    const matched = text.slice(match.from, match.to);
    const expanded = matcher.expand(matched, replacement);
    const value = options.preserveCase
      ? applyCase(matched, expanded)
      : expanded;
    rows.push({
      line: li + 1,
      before: text.slice(lineStart, lineEnd),
      after:
        text.slice(lineStart, match.from) +
        value +
        text.slice(match.to, lineEnd),
    });
    if (rows.length >= 200) break;
  }
  return rows;
}
