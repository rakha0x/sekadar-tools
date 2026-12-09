"use client";

import { useCallback, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Copy, Check, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { ToolDetailHeader } from "@/components/tool-detail-header";

/**
 * Clipboard copy with fallback; `copied` is true for 2s after a successful
 * copy. Returns [copied, copy].
 */
export function useCopy(text: string): [boolean, () => Promise<void>] {
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);

  const copy = useCallback(async () => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
      document.body.removeChild(textarea);
    }
    if (ok) {
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2000);
    }
  }, [text]);

  return [copied, copy];
}

interface WorkbenchShellProps {
  title: string;
  description: string;
  icon: LucideIcon;
  badges?: ReactNode;
  toolbar?: ReactNode;
  children: ReactNode;
  footerNote?: ReactNode;
}

export function WorkbenchShell({
  title,
  description,
  icon,
  badges,
  toolbar,
  children,
  footerNote,
}: WorkbenchShellProps) {
  return (
    <div className="space-y-2.5">
      <ToolDetailHeader title={title} description={description} icon={icon} actions={badges} />
      {toolbar}
      <div className="grid gap-3">{children}</div>
      {footerNote}
    </div>
  );
}

interface WorkbenchToolbarProps {
  left?: ReactNode;
  right?: ReactNode;
}

/** Compact toolbar row: left group (segmented/modes), right group (icon buttons). */
export function WorkbenchToolbar({ left, right }: WorkbenchToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border/60 bg-card px-2.5 py-2">
      {left && <div className="flex items-center gap-2">{left}</div>}
      {left && right && <span className="hidden h-4 w-px bg-border sm:block" aria-hidden />}
      {right && (
        <div className="ml-auto flex items-center gap-2">
          {right}
        </div>
      )}
    </div>
  );
}

/** Standard icon copy button: Copy → Check (emerald) for 2s. */
export function WorkbenchCopyButton({
  text,
  label = "Copy",
  className,
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [copied, copy] = useCopy(text);
  return (
    <button
      type="button"
      onClick={() => void copy()}
      title={copied ? "Copied!" : `Copy ${label.toLowerCase()}`}
      aria-label={copied ? `Copied ${label.toLowerCase()}` : `Copy ${label.toLowerCase()}`}
      className={cn(
        "flex size-7 items-center justify-center rounded-md border border-border/60 bg-background text-xs text-foreground transition-colors hover:bg-muted",
        className
      )}
    >
      {copied ? (
        <Check className="size-3.5 text-emerald-500" />
      ) : (
        <Copy className="size-3.5" />
      )}
    </button>
  );
}

interface WorkbenchPanelProps {
  title?: string;
  meta?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function WorkbenchPanel({
  title,
  meta,
  actions,
  children,
  className,
}: WorkbenchPanelProps) {
  return (
    <section className={cn("rounded-xl border border-border/60 bg-card", className)}>
      {(title || meta || actions) && (
        <div className="flex items-center gap-2 border-b border-border/60 px-3 py-2">
          {title && (
            <h3 className="text-xs font-medium tracking-tight text-foreground">{title}</h3>
          )}
          {meta && <span className="text-xs tabular-nums text-muted-foreground">{meta}</span>}
          {actions && (
            <div className="ml-auto flex items-center gap-1.5">{actions}</div>
          )}
        </div>
      )}
      <div className="p-3">{children}</div>
    </section>
  );
}

interface StatProps {
  label: string;
  value: string | number;
}

export function Stat({ label, value }: StatProps) {
  return (
    <div className="flex items-baseline gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <span className="text-[13px] font-medium tabular-nums text-foreground">
        {value}
      </span>
    </div>
  );
}

interface WorkbenchErrorProps {
  title: string;
  message?: string;
}

export function WorkbenchError({ title, message }: WorkbenchErrorProps) {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2">
      <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-destructive">{title}</p>
        {message && <p className="text-xs text-muted-foreground">{message}</p>}
      </div>
    </div>
  );
}

interface WorkbenchAboutProps {
  title: string;
  /** Rows of [term, definition]; rendered as a 2-col list. */
  columns: string[][];
  badges?: string[];
}

export function WorkbenchAbout({ title, columns, badges }: WorkbenchAboutProps) {
  return (
    <section className="rounded-xl border border-border/60 bg-card p-3">
      <h2 className="text-xs font-semibold tracking-tight text-foreground">{title}</h2>
      <dl className="mt-2 grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
        {columns.map(([term, def]) => (
          <div key={term} className="grid grid-cols-[minmax(4rem,7rem)_1fr] gap-2">
            <dt className="text-xs font-medium text-foreground">{term}</dt>
            <dd className="text-xs leading-relaxed text-muted-foreground">{def}</dd>
          </div>
        ))}
      </dl>
      {badges && badges.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {badges.map((badge) => (
            <span
              key={badge}
              className="rounded-md border border-border/60 bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground"
            >
              {badge}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
