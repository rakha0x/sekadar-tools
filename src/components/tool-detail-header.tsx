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
    <div className="flex items-center gap-2.5 rounded-xl border border-border/60 bg-card/80 px-3 py-2.5">
      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[#c5030c] shadow-sm shadow-[#c5030c]/20">
        <Icon className="size-4 text-white" />
      </div>
      <div className="min-w-0">
        <h1 className="text-sm font-semibold tracking-tight">{title}</h1>
        <p className="line-clamp-1 text-xs text-muted-foreground sm:line-clamp-none">
          {description}
        </p>
      </div>
      {actions && (
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {actions}
        </div>
      )}
    </div>
  );
}
