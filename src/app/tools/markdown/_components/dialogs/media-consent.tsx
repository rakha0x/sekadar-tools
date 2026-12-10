"use client";

import * as React from "react";
import { LS } from "../../_lib/constants";
import { setMediaConsentRequester } from "../../_lib/media/upload";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface PendingConsent {
  promise: Promise<boolean>;
  resolve: (allowed: boolean) => void;
}

let pending: PendingConsent | null = null;
const subscribers = new Set<() => void>();

function subscribe(subscriber: () => void): () => void {
  subscribers.add(subscriber);
  return () => {
    subscribers.delete(subscriber);
  };
}

function getSnapshot(): Promise<boolean> | null {
  return pending?.promise ?? null;
}

function notify(): void {
  for (const subscriber of subscribers) subscriber();
}

function settlePending(allowed: boolean): void {
  const current = pending;
  if (!current) return;
  pending = null;
  current.resolve(allowed);
  notify();
}

/**
 * Open the media-consent dialog and resolve `true` when the user allows and
 * `false` when they decline. Concurrent callers share the pending promise.
 */
export function requestMediaConsent(): Promise<boolean> {
  if (pending) return pending.promise;
  const { promise, resolve } = Promise.withResolvers<boolean>();
  pending = { promise, resolve };
  notify();
  return promise;
}

/**
 * Renders the pending consent dialog. Mount it once inside the Markdown
 * workspace; it is what makes `uploadMedia` able to ask for consent (this
 * host registers `requestMediaConsent` with the media library on mount).
 */
export function MediaConsentHost(): React.ReactElement | null {
  const pending = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  React.useEffect(() => {
    setMediaConsentRequester(requestMediaConsent);
    return () => setMediaConsentRequester(null);
  }, []);

  if (!pending) return null;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) settlePending(false);
      }}
    >
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Upload media?</DialogTitle>
          <DialogDescription>
            Uploads are stored publicly for 90 days at an unguessable HTTPS
            URL.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => settlePending(false)}>
            Decline
          </Button>
          <Button
            onClick={() => {
              try {
                localStorage.setItem(LS.mediaConsent, "1");
              } catch {
                // Storage unavailable: consent stays session-only.
              }
              settlePending(true);
            }}
          >
            Allow
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
