"use client";

import { useCallback, useEffect, useRef } from "react";
import type { Ref } from "react";
import type { HeadingInfo, TocOptions } from "../_lib/render/render";
import type { VisualSettings } from "../_lib/types";
import { DEFAULT_VISUAL_SETTINGS } from "../_lib/types";
import { computeStats, renderMarkdown } from "../_lib/render/render";
import { useState } from "react";

export interface PreviewProps {
  html: string;
  headings: HeadingInfo[];
  visual: VisualSettings;
  theme: "light" | "dark";
  direction: "ltr" | "rtl";
  onReady?: (root: HTMLElement) => void;
  onScrollRatio?: (r: number) => void;
  scrollRef?: Ref<HTMLDivElement>;
  contextItems?: { label: string; onClick: () => void }[];
}

export function PreviewStats({ text }: { text: string }) {
  const stats = computeStats(text);
  return (
    <span>
      {stats.minutes} Min Read · {stats.words} Words · {stats.chars} Chars
    </span>
  );
}

export function useMarkdownPreview(
  text: string,
  visual: VisualSettings = DEFAULT_VISUAL_SETTINGS
) {
  const [state, setState] = useState<{
    html: string;
    headings: HeadingInfo[];
    hasMath: boolean;
  }>({ html: "", headings: [], hasMath: false });

  useEffect(() => {
    let cancelled = false;
    void renderMarkdown(text, visual).then((result) => {
      if (!cancelled) setState(result);
    });
    return () => {
      cancelled = true;
    };
  }, [text, visual]);

  return state;
}

export function Preview({
  html,
  visual,
  theme,
  direction,
  onReady,
  onScrollRatio,
  scrollRef,
  contextItems,
}: PreviewProps) {
  const articleRef = useRef<HTMLElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  void contextItems;

  useEffect(() => {
    const article = articleRef.current;
    if (!article) return;
    article.innerHTML = html;
    let cancelled = false;
    const controller = new AbortController();
    void import("../_lib/diagrams/enhance")
      .then((mod) =>
        mod.enhancePreview(article, visual, {
          theme,
          signal: controller.signal,
        })
      )
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) onReady?.(article);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [html, visual, theme, onReady]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || !onScrollRatio) return;
    const onScroll = () => {
      const max = scroller.scrollHeight - scroller.clientHeight;
      onScrollRatio(max > 0 ? scroller.scrollTop / max : 0);
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", onScroll);
  }, [onScrollRatio]);

  const setScroller = useCallback(
    (node: HTMLDivElement | null) => {
      scrollerRef.current = node;
      if (typeof scrollRef === "function") {
        scrollRef(node);
      } else if (scrollRef && typeof scrollRef === "object") {
        (scrollRef as { current: HTMLDivElement | null }).current = node;
      }
    },
    [scrollRef]
  );

  const setArticle = useCallback((node: HTMLElement | null) => {
    articleRef.current = node;
  }, []);

  return (
    <div ref={setScroller} className="md-preview-scroll overflow-auto">
      <article ref={setArticle} className="md-preview" dir={direction} />
    </div>
  );
}

export type { TocOptions };
