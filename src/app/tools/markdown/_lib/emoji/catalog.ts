import { gemoji } from "gemoji";

export interface EmojiEntry {
  emoji: string;
  names: string[];
  tags: string[];
  description: string;
  category: string;
}

export const EMOJI_CATEGORY_ORDER = [
  "Smileys & Emotion",
  "People & Body",
  "Animals & Nature",
  "Food & Drink",
  "Travel & Places",
  "Activities",
  "Objects",
  "Symbols",
  "Flags",
] as const;

export const EMOJI: EmojiEntry[] = gemoji.map((entry) => ({
  emoji: entry.emoji,
  names: entry.names,
  tags: entry.tags,
  description: entry.description,
  category: entry.category,
}));

const BY_NAME = new Map<string, EmojiEntry>();
for (const entry of EMOJI) {
  for (const name of entry.names) {
    if (!BY_NAME.has(name)) BY_NAME.set(name, entry);
  }
}

export interface EmojiGroup {
  name: string;
  entries: EmojiEntry[];
}

export const EMOJI_GROUPS: EmojiGroup[] = EMOJI_CATEGORY_ORDER.map((name) => ({
  name,
  entries: EMOJI.filter((entry) => entry.category === name),
})).filter((group) => group.entries.length > 0);

export function findEmoji(name: string): EmojiEntry | undefined {
  return BY_NAME.get(name);
}

export function primaryName(entry: EmojiEntry): string {
  return entry.names[0] ?? "";
}

let modifierBase: RegExp | null = null;
try {
  modifierBase = new RegExp("\\p{Emoji_Modifier_Base}", "u");
} catch {
  modifierBase = null;
}

const FALLBACK_BASES = new Set(
  "👋🤚🖐✋🖖👌🤌🤏✌🤞🤟🤘🤙👈👉👆🖕👇☝👍👎✊👊🤛🤜👏🙌👐🤲🙏💅🤳💪🦵🦶👂👃🧠🦷🦴👀👁👅👄👶🧒👦👧🧑👨👩🧓👴👵".split(
    ""
  )
);

/** Whether the given emoji accepts a U+1F3FB..U+1F3FF skin-tone modifier. */
export function supportsSkinTone(emoji: string): boolean {
  const base = emoji.replace(/[\uFE0E\uFE0F]/g, "");
  if (modifierBase) {
    modifierBase.lastIndex = 0;
    return modifierBase.test(base);
  }
  return FALLBACK_BASES.has(base);
}

const TONES = ["", "\u{1F3FB}", "\u{1F3FC}", "\u{1F3FD}", "\u{1F3FE}", "\u{1F3FF}"];

/**
 * Append a skin-tone modifier when the emoji supports it. `tone` is 0 (none)
 * or 1..5 (U+1F3FB..U+1F3FF). Emoji using ZWJ sequences are returned unchanged.
 */
export function withSkinTone(emoji: string, tone: number): string {
  if (!tone || tone <= 0) return emoji;
  if (emoji.includes("\u200D")) return emoji;
  const base = emoji.replace(/[\uFE0E\uFE0F]/g, "");
  if (!supportsSkinTone(base)) return emoji;
  return base + TONES[Math.min(5, Math.max(1, Math.floor(tone)))];
}

export function emojiForShortcode(name: string, tone = 0): string | undefined {
  const entry = BY_NAME.get(name);
  if (!entry) return undefined;
  return withSkinTone(entry.emoji, tone);
}

export function searchEmoji(query: string): EmojiEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return EMOJI;
  return EMOJI.filter(
    (entry) =>
      entry.names.some((name) => name.includes(q)) ||
      entry.tags.some((tag) => tag.toLowerCase().includes(q)) ||
      entry.description.toLowerCase().includes(q) ||
      entry.emoji === query
  );
}