"use client";

import type { ReactNode } from "react";
import { Toast } from "@base-ui/react/toast";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastVariant = "info" | "success" | "error" | "progress";

export interface ToastOptions {
  title: string;
  description?: string;
  variant?: ToastVariant;
  /** 0..1 progress bar; only rendered for variant "progress" */
  progress?: number;
}

interface ToastData {
  progress?: number;
}

const manager = Toast.createToastManager<ToastData>();

function timeoutFor(variant: ToastVariant): number {
  if (variant === "progress") return 0;
  if (variant === "error") return 6000;
  return 4000;
}

export interface ToastApi {
  (options: ToastOptions): string;
  update(id: string, options: Partial<ToastOptions>): void;
  dismiss(id: string): void;
}

export const toast: ToastApi = Object.assign(
  (options: ToastOptions): string => {
    const variant = options.variant ?? "info";
    return manager.add({
      title: options.title,
      description: options.description,
      type: variant,
      timeout: timeoutFor(variant),
      data:
        options.progress !== undefined
          ? { progress: options.progress }
          : undefined,
    });
  },
  {
    update(id: string, options: Partial<ToastOptions>): void {
      manager.update(id, {
        ...(options.title !== undefined ? { title: options.title } : {}),
        ...(options.description !== undefined
          ? { description: options.description }
          : {}),
        ...(options.variant !== undefined
          ? { type: options.variant, timeout: timeoutFor(options.variant) }
          : {}),
        ...(options.progress !== undefined
          ? { data: { progress: options.progress } }
          : {}),
      });
    },
    dismiss(id: string): void {
      manager.close(id);
    },
  }
);

export function useToasts(): ToastApi {
  return toast;
}

function Toaster() {
  const { toasts } = Toast.useToastManager<ToastData>();
  return (
    <Toast.Portal>
      <Toast.Viewport className="fixed right-4 bottom-4 z-[100] flex w-80 flex-col gap-2 outline-none">
        {toasts.map((t) => {
          const variant = (t.type ?? "info") as ToastVariant;
          const progress = t.data?.progress;
          return (
            <Toast.Root
              key={t.id}
              toast={t}
              role="status"
              className={cn(
                "pointer-events-auto relative flex flex-col gap-1 rounded-lg border bg-card p-3 pr-8 shadow-lg",
                variant === "error" && "border-destructive/50",
                variant === "success" && "border-emerald-500/50"
              )}
            >
              <Toast.Title className="text-sm font-medium" />
              {t.description ? (
                <Toast.Description className="text-xs text-muted-foreground" />
              ) : null}
              {variant === "progress" && typeof progress === "number" ? (
                <div
                  className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(progress * 100)}
                >
                  <div
                    className="h-full rounded-full bg-primary transition-[width]"
                    style={{ width: `${Math.round(progress * 100)}%` }}
                  />
                </div>
              ) : null}
              <Toast.Close
                aria-label="Dismiss"
                className="absolute top-2 right-2 rounded p-1 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </Toast.Close>
            </Toast.Root>
          );
        })}
      </Toast.Viewport>
    </Toast.Portal>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  return (
    <Toast.Provider toastManager={manager} limit={5}>
      {children}
      <Toaster />
    </Toast.Provider>
  );
}
