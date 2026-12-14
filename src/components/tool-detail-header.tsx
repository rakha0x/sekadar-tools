import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface ToolDetailHeaderProps {
  title: string;
  description: string;
  icon: LucideIcon;
  actions?: ReactNode;
}

export function ToolDetailHeader({
  title,
  description,
  icon: Icon,
  actions,
}: ToolDetailHeaderProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-border/70 bg-card px-3.5 py-2.5 shadow-2xs">
      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#c5030c] shadow-sm shadow-[#c5030c]/20">
        <Icon className="size-4 text-white" />
      </div>
      <div className="min-w-0">
        <h1 className="text-sm font-semibold tracking-tight">{title}</h1>
        <p className="line-clamp-1 text-xs text-muted-foreground">
          {description}
        </p>
      </div>
      {actions && (
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {actions}
        </div>
      )}
    </div>
  );
}
