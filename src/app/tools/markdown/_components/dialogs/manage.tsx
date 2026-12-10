"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";

export function RenameDialog({
  open,
  onOpenChange,
  initial,
  title,
  onRename,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  initial: string;
  title: string;
  onRename(name: string): void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (v) setValue(initial);
        onOpenChange(v);
      }}
    >
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="md-rename">Name</Label>
          <Input
            id="md-rename"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                const trimmed = value.trim();
                if (!trimmed) {
                  toast({ title: "Name cannot be empty", variant: "error" });
                  return;
                }
                onRename(trimmed);
                onOpenChange(false);
              }
            }}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              const trimmed = value.trim();
              if (!trimmed) {
                toast({ title: "Name cannot be empty", variant: "error" });
                return;
              }
              onRename(trimmed);
              onOpenChange(false);
            }}
          >
            Rename
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function NewItemDialog({
  open,
  onOpenChange,
  title,
  placeholder,
  actionLabel,
  onCreate,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  title: string;
  placeholder: string;
  actionLabel: string;
  onCreate(name: string): void;
}) {
  const [value, setValue] = useState("");
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (v) setValue("");
        onOpenChange(v);
      }}
    >
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="md-new-item">Name</Label>
          <Input
            id="md-new-item"
            value={value}
            placeholder={placeholder}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                const trimmed = value.trim();
                if (!trimmed) {
                  toast({ title: "Name cannot be empty", variant: "error" });
                  return;
                }
                onCreate(trimmed);
                onOpenChange(false);
              }
            }}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              const trimmed = value.trim();
              if (!trimmed) {
                toast({ title: "Name cannot be empty", variant: "error" });
                return;
              }
              onCreate(trimmed);
              onOpenChange(false);
            }}
          >
            {actionLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function MoveDialog({
  open,
  onOpenChange,
  destinations,
  onMove,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  destinations: { id: string | null; root: "workspace" | "secret"; label: string }[];
  onMove(destination: { id: string | null; root: "workspace" | "secret" }): void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Move</DialogTitle>
          <DialogDescription>Choose a destination folder.</DialogDescription>
        </DialogHeader>
        <div className="flex max-h-64 flex-col gap-1 overflow-auto">
          {destinations.map((d) => (
            <Button
              key={`${d.root}:${d.id ?? "root"}`}
              variant="ghost"
              className="justify-start"
              onClick={() => {
                onMove(d);
                onOpenChange(false);
              }}
            >
              {d.label}
            </Button>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  actionLabel,
  destructive,
  onConfirm,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  title: string;
  description?: string;
  actionLabel: string;
  destructive?: boolean;
  onConfirm(): void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? (
            <DialogDescription>{description}</DialogDescription>
          ) : null}
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            onClick={() => {
              onConfirm();
              onOpenChange(false);
            }}
          >
            {actionLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
