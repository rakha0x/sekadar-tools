"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Search, X } from "lucide-react";
import { tools } from "@/lib/tools";

const categories = Array.from(new Set(tools.map((t) => t.category)));

export function ToolsMegaMenu({ onClose }: { onClose: () => void }) {
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onClick);
    };
  }, [onClose]);

  const q = query.trim().toLowerCase();
  const filtered = q ? tools.filter((t) => t.title.toLowerCase().includes(q)) : tools;
  const shownCategories = categories.filter((c) =>
    filtered.some((t) => t.category === c),
  );

  return (
    <div
      ref={containerRef}
      className="fixed inset-x-0 top-14 z-40 md:hidden"
      role="dialog"
      aria-label="Tools menu"
    >
      <div className="mx-2 max-h-[calc(100vh-5rem)] overflow-y-auto rounded-2xl border border-border/60 bg-card p-3 shadow-xl">
        <div className="mb-3 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tools…"
              aria-label="Search tools"
              className="w-full rounded-full border border-border/60 bg-background py-1.5 pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[#c5030c]/30"
            />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>

        {shownCategories.length === 0 && (
          <p className="px-2 py-6 text-center text-xs text-muted-foreground">
            No tools found.
          </p>
        )}

        {shownCategories.map((category, i) => (
          <div key={category} className={i > 0 ? "mt-3 border-t border-border/40 pt-3" : ""}>
            <h3 className="px-2 pb-1 text-[10px] uppercase tracking-wider text-muted-foreground">
              {category}
            </h3>
            <ul className="flex flex-col gap-0.5">
              {filtered
                .filter((t) => t.category === category)
                .map((tool) => {
                  const Icon = tool.icon;
                  const active = pathname === tool.href;
                  return (
                    <li key={tool.href}>
                      <Link
                        href={tool.href}
                        onClick={onClose}
                        aria-current={active ? "page" : undefined}
                        className={`flex items-start gap-2.5 rounded-lg px-2 py-1.5 text-xs transition-colors ${
                          active
                            ? "bg-[#c5030c]/10 text-foreground"
                            : "text-foreground hover:bg-muted"
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md ${
                            active
                              ? "bg-[#c5030c]/15 text-[#c5030c]"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          <Icon className="size-3.5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5 font-medium">
                            {tool.title}
                            {tool.isNew && (
                              <span className="rounded-full bg-[#c5030c]/10 px-1.5 py-px text-[9px] font-semibold uppercase tracking-wide text-[#c5030c]">
                                New
                              </span>
                            )}
                          </span>
                          <span className="block truncate text-[11px] text-muted-foreground">
                            {tool.description}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
