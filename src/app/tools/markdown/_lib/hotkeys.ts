"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";

export interface WorkspaceHotkeys {
  onToggleEditPreview: () => void;
  onToggleSidebar: () => void;
  onToggleSyncScroll: () => void;
  onCopyMarkdown: () => void;
  onFocusSearch: () => void;
  onOpenFile: () => void;
  onExportMarkdown: () => void;
  onNewDocument: () => void;
  onCloseTab: () => void;
  onNextDoc: () => void;
  onPrevDoc: () => void;
  onToggleFullscreen: () => void;
  onCloseTopmost: () => boolean;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  return target.closest?.('[contenteditable="true"], .cm-content') !== null;
}

/**
 * One workspace-level keydown listener. Calls preventDefault only for
 * shortcuts this workspace actually handles. Editor-level shortcuts live in
 * the CodeMirror keymap; dialogs consume Escape first (they stop
 * propagation), so onCloseTopmost runs last.
 */
export function useWorkspaceHotkeys(
  handlers: WorkspaceHotkeys,
  enabledRef?: RefObject<boolean>
): void {
  const ref = useRef(handlers);
  useEffect(() => {
    ref.current = handlers;
  }, [handlers]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (enabledRef?.current === false) return;
      const h = ref.current;
      const mod = event.metaKey || event.ctrlKey;
      const key = event.key;

      if (key === "Escape") {
        if (h.onCloseTopmost()) event.preventDefault();
        return;
      }

      if (key === "F11") {
        event.preventDefault();
        h.onToggleFullscreen();
        return;
      }

      // Ctrl-Tab / Ctrl-Shift-Tab: document switching (browser may intercept;
      // Alt-Shift-t / Alt-Shift-w are the guaranteed fallbacks).
      if (event.ctrlKey && !event.metaKey && key === "Tab") {
        event.preventDefault();
        if (event.shiftKey) h.onPrevDoc();
        else h.onNextDoc();
        return;
      }

      if (event.altKey && event.shiftKey && (key === "T" || key === "t")) {
        event.preventDefault();
        h.onNewDocument();
        return;
      }
      if (event.altKey && event.shiftKey && (key === "W" || key === "w")) {
        event.preventDefault();
        h.onCloseTab();
        return;
      }

      if (!mod) return;

      const lower = key.toLowerCase();

      if (mod && key === "e" && !event.shiftKey) {
        // Mod-e: Edit <-> Preview toggle. Skip when typing in inputs; the
        // CodeMirror surface is fine (it has no Mod-e binding).
        if (isEditableTarget(event.target) && !(event.target as HTMLElement).closest?.(".cm-content")) {
          return;
        }
        event.preventDefault();
        h.onToggleEditPreview();
        return;
      }

      if (mod && event.shiftKey && lower === "l") {
        event.preventDefault();
        h.onToggleSidebar();
        return;
      }
      if (mod && event.shiftKey && lower === "s") {
        event.preventDefault();
        h.onToggleSyncScroll();
        return;
      }
      if (mod && event.shiftKey && lower === "c") {
        event.preventDefault();
        h.onCopyMarkdown();
        return;
      }
      if (mod && lower === "p") {
        event.preventDefault();
        h.onFocusSearch();
        return;
      }
      if (mod && lower === "o") {
        event.preventDefault();
        h.onOpenFile();
        return;
      }
      if (mod && lower === "s" && !event.shiftKey) {
        event.preventDefault();
        h.onExportMarkdown();
        return;
      }
      if (mod && lower === "n") {
        event.preventDefault();
        h.onNewDocument();
        return;
      }
      if (mod && lower === "t") {
        event.preventDefault();
        h.onNewDocument();
        return;
      }
      if (mod && lower === ",") {
        event.preventDefault();
        return;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabledRef]);
}

export function useFullscreen(onChange?: (on: boolean) => void) {
  const [fullscreen, setFullscreen] = useState(false);

  const toggle = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Fallback handled by caller via expanded view; report current state.
      onChange?.(false);
    }
  }, [onChange]);

  useEffect(() => {
    const onChangeEvent = () => {
      const on = document.fullscreenElement !== null;
      setFullscreen(on);
      onChange?.(on);
    };
    document.addEventListener("fullscreenchange", onChangeEvent);
    return () => document.removeEventListener("fullscreenchange", onChangeEvent);
  }, [onChange]);

  return { fullscreen, toggle };
}
