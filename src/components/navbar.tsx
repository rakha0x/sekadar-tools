"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "@/components/theme-provider";
import { Sun, Moon, ChevronDown, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { tools, type ToolDefinition } from "@/lib/tools";
import { ToolsMegaMenu } from "@/components/tools-mega-menu";

const categories = Array.from(new Set(tools.map((t) => t.category)));

function DesktopToolItem({
  tool,
  onNavigate,
}: {
  tool: ToolDefinition;
  onNavigate: () => void;
}) {
  const pathname = usePathname();
  const Icon = tool.icon;
  const active = pathname === tool.href;
  return (
    <Link
      href={tool.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={`flex items-start gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors ${
        active
          ? "bg-[#c5030c]/10 text-foreground"
          : "text-foreground hover:bg-muted"
      }`}
    >
      <span
        className={`flex size-7 shrink-0 items-center justify-center rounded-md ${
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
        <span className="line-clamp-1 text-[11px] text-muted-foreground">
          {tool.description}
        </span>
      </span>
    </Link>
  );
}

function DesktopToolsPanel({ onNavigate }: { onNavigate: () => void }) {
  return (
    <div className="absolute left-1/2 top-full z-40 w-max -translate-x-1/2 pt-2">
      <div className="rounded-2xl border border-border/60 bg-card p-3 shadow-xl">
        <div className="flex min-w-[480px] max-w-[560px] flex-col">
          {categories.map((category, i) => (
            <div
              key={category}
              className={i > 0 ? "mt-3 border-t border-border/40 pt-3" : ""}
            >
              <h3 className="px-2 pb-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                {category}
              </h3>
              <div className="grid grid-cols-2 gap-0.5">
                {tools
                  .filter((t) => t.category === category)
                  .map((tool) => (
                    <DesktopToolItem key={tool.href} tool={tool} onNavigate={onNavigate} />
                  ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const isToolsPage = pathname.startsWith("/tools");

  const [clickOpen, setClickOpen] = useState(false);
  const [hoverOpen, setHoverOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const toolsRef = useRef<HTMLDivElement>(null);

  const panelOpen = clickOpen || hoverOpen;

  useEffect(() => {
    if (!panelOpen && !mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setClickOpen(false);
        setMobileOpen(false);
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (toolsRef.current && !toolsRef.current.contains(e.target as Node)) {
        setClickOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [panelOpen, mobileOpen]);

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/50 bg-background/80 backdrop-blur-xl supports-backdrop-filter:bg-background/60">
      <div className="relative flex h-14 w-full items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="group flex shrink-0 items-center gap-2.5 font-semibold tracking-tight text-foreground transition-colors hover:text-foreground/80"
        >
          <span className="text-base sm:text-lg">
            Sekadar<span className="text-[#c5030c]">Tools</span>
          </span>
        </Link>

        <div className="absolute left-1/2 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 md:block">
          <div className="relative flex items-center gap-1 rounded-full border border-border/70 bg-card/80 p-1">
            <Link
              href="/"
              className={`rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
                !isToolsPage
                  ? "bg-[#c5030c] text-white"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Home
            </Link>
            <div
              ref={toolsRef}
              className="relative"
              onPointerEnter={() => setHoverOpen(true)}
              onPointerLeave={() => setHoverOpen(false)}
            >
              <button
                type="button"
                onClick={() => setClickOpen((v) => !v)}
                aria-expanded={panelOpen}
                aria-haspopup="true"
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
                  isToolsPage
                    ? "bg-[#c5030c] text-white"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Tools
                <ChevronDown
                  className={`size-3.5 transition-transform ${panelOpen ? "rotate-180" : ""}`}
                />
              </button>
              {panelOpen && <DesktopToolsPanel onNavigate={() => setClickOpen(false)} />}
            </div>
          </div>
        </div>

        <div className="relative flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            aria-haspopup="dialog"
            aria-label="Tools menu"
            className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:hidden"
          >
            <Menu className="size-4" />
          </button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            aria-label="Toggle theme"
            className="rounded-full"
          >
            {resolvedTheme === "dark" ? (
              <Sun className="size-4" />
            ) : (
              <Moon className="size-4" />
            )}
          </Button>
          <a
            href="https://github.com/rakha-elctrnx/sekadar-tools"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub"
            className="inline-flex size-8 items-center justify-center rounded-full border border-border/70 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <svg className="size-4" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
            </svg>
          </a>
          {mobileOpen && <ToolsMegaMenu onClose={() => setMobileOpen(false)} />}
        </div>
      </div>
    </header>
  );
}
