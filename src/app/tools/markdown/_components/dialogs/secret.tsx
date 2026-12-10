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

export function SecretUnlockDialog({
  open,
  onOpenChange,
  mode,
  onSubmit,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  mode: "unlock" | "create";
  onSubmit(password: string): Promise<boolean>;
}) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (password.length === 0) {
      toast({ title: "Enter a password", variant: "error" });
      return;
    }
    setBusy(true);
    try {
      const ok = await onSubmit(password);
      if (ok) {
        setPassword("");
        onOpenChange(false);
      } else {
        toast({ title: "Wrong password", variant: "error" });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (v) setPassword("");
        onOpenChange(v);
      }}
    >
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "Create Secret Workspace" : "Unlock Secret Workspace"}
          </DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? "Protect secret documents with a password. The key stays in memory; reloading locks the workspace."
              : "Enter your password to unlock secret documents."}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="md-secret-password">Password</Label>
          <Input
            id="md-secret-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void submit();
            }}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={busy}>
            {busy
              ? "Working…"
              : mode === "create"
                ? "Create"
                : "Unlock"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
