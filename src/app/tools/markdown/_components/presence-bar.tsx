"use client";

import { useEffect, useState } from "react";
import type { Awareness } from "y-protocols/awareness";

export interface PresenceBarProps {
  awareness: Awareness;
  selfName?: string;
  max?: number;
}

interface Participant {
  clientId: number;
  name: string;
  color: string;
}

export function PresenceBar({ awareness, max = 5 }: PresenceBarProps) {
  const [participants, setParticipants] = useState<Participant[]>([]);

  useEffect(() => {
    const update = () => {
      const list: Participant[] = [];
      for (const [clientId, state] of awareness.getStates()) {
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
    awareness.on("change", update);
    const prune = window.setInterval(update, 5000);
    return () => {
      awareness.off("change", update);
      window.clearInterval(prune);
    };
  }, [awareness]);

  if (participants.length === 0) return null;
  const shown = participants.slice(0, max);
  const extra = participants.length - shown.length;

  return (
    <div className="flex items-center" aria-label="Live participants">
      {shown.map((p) => (
        <span
          key={p.clientId}
          title={p.name}
          aria-label={p.name}
          className="-ml-1 flex size-6 items-center justify-center rounded-full border-2 border-background text-[10px] font-medium text-white first:ml-0"
          style={{ backgroundColor: p.color }}
        >
          {p.name.slice(0, 1).toUpperCase()}
        </span>
      ))}
      {extra > 0 ? (
        <span className="-ml-1 flex size-6 items-center justify-center rounded-full border-2 border-background bg-muted text-[10px] font-medium text-muted-foreground">
          +{extra}
        </span>
      ) : null}
    </div>
  );
}
