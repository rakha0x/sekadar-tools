"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import {
  isLiveAvailable,
  startLive,
  type LiveSession,
} from "../_lib/live/session";
import type { ReviewThread } from "../_lib/types";

export interface LiveShareDialogProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  docId: string;
  text: string;
  threads: ReviewThread[];
  name: string;
  onNameChange(name: string): void;
  onSession(session: LiveSession): void;
}

export function LiveShareDialog({
  open,
  onOpenChange,
  docId,
  text,
  threads,
  name,
  onNameChange,
  onSession,
}: LiveShareDialogProps) {
  const [access, setAccess] = useState<"edit" | "view">("edit");
  const [displayName, setDisplayName] = useState(name);
  const [busy, setBusy] = useState(false);
  const [session, setSession] = useState<LiveSession | null>(null);

  useEffect(() => {
    if (open) {
      setDisplayName(name);
      setSession(null);
    }
  }, [open, name]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("md.liveName");
      if (stored) {
        setDisplayName(stored);
        onNameChange(stored);
      }
    } catch {
      /* storage unavailable */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const inviteUrl = useMemo(() => {
    if (!session) return null;
    return session.inviteUrl(access);
  }, [session, access]);

  const participants = useParticipants(session);

  const start = async () => {
    const trimmed = displayName.trim();
    if (trimmed === "") {
      toast({ title: "Enter a display name", variant: "error" });
      return;
    }
    setBusy(true);
    try {
      localStorage.setItem("md.liveName", trimmed);
    } catch {
      /* storage unavailable */
    }
    onNameChange(trimmed);
    try {
      const next = await startLive({ docId, text, threads, name: trimmed });
      setSession(next);
      onSession(next);
    } catch (error) {
      toast({
        title: "Could not start Live Share",
        description: error instanceof Error ? error.message : String(error),
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  const copyInvite = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      toast({ title: "Invite link copied", variant: "success" });
    } catch {
      toast({ title: "Could not copy invite", variant: "error" });
    }
  };

  const endSession = () => {
    session?.end();
    setSession(null);
    onOpenChange(false);
  };

  if (!isLiveAvailable()) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Live Share</DialogTitle>
            <DialogDescription>
              Set NEXT_PUBLIC_MARKDOWN_SHARE_URL to enable Live Share.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Live Share</DialogTitle>
          <DialogDescription>
            Invite others to view or edit this document in real time.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="live-name">Display name</Label>
            <Input
              id="live-name"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder="Your name"
              disabled={session !== null}
            />
          </div>
          <div className="flex items-center gap-3">
            <Label>Access</Label>
            <div
              className="flex flex-1 gap-1 rounded-lg bg-muted p-1"
              role="radiogroup"
              aria-label="Live access"
            >
              {(
                [
                  { value: "edit", label: "Can edit" },
                  { value: "view", label: "View only" },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={access === option.value}
                  disabled={busy}
                  onClick={() => setAccess(option.value)}
                  className={
                    "flex-1 rounded-md px-3 py-1 text-xs transition-colors " +
                    (access === option.value
                      ? "bg-background font-medium text-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-background/50")
                  }
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          {inviteUrl ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded bg-muted px-2 py-1 text-xs">
                  {inviteUrl}
                </code>
                <Button size="xs" onClick={() => void copyInvite()}>
                  Copy invite link
                </Button>
              </div>
              {participants.length > 0 ? (
                <ul className="flex flex-col gap-1">
                  {participants.map((p) => (
                    <li
                      key={p.clientId}
                      className="flex items-center gap-2 text-xs"
                    >
                      <span
                        aria-hidden="true"
                        className="flex size-6 items-center justify-center rounded-full text-[10px] font-medium text-white"
                        style={{ backgroundColor: p.color }}
                      >
                        {p.name.slice(0, 1).toUpperCase()}
                      </span>
                      <span>{p.name}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
        <DialogFooter>
          {session ? (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
              <Button variant="destructive" onClick={endSession}>
                End live session
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button onClick={() => void start()} disabled={busy}>
                {busy ? "Starting…" : "Start session"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function useParticipants(session: LiveSession | null) {
  const [participants, setParticipants] = useState<
    { clientId: number; name: string; color: string }[]
  >([]);
  useEffect(() => {
    if (!session) {
      setParticipants([]);
      return;
    }
    const update = () => {
      const list: { clientId: number; name: string; color: string }[] = [];
      for (const [clientId, state] of session.awareness.getStates()) {
        const user = (state as { user?: { name?: string; color?: string } })
          .user;
        if (!user?.name) continue;
        list.push({
          clientId,
          name: user.name,
          color: user.color ?? "#666",
        });
      }
      setParticipants(list);
    };
    update();
    session.awareness.on("change", update);
    return () => {
      session.awareness.off("change", update);
    };
  }, [session]);
  return participants;
}
