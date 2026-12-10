import type { EditorView } from "@codemirror/view";

export type EditorDialogName =
  | "link"
  | "image"
  | "table"
  | "reference"
  | "alert"
  | "symbols"
  | "emoji"
  | "diagram";

export const OPEN_DIALOG_EVENT = "md:open-dialog";
export const FIND_EVENT = "md:find";

let activeView: EditorView | null = null;
let activeDocId: string | null = null;
const viewListeners = new Set<() => void>();

export function setActiveView(view: EditorView | null): void {
  if (activeView === view) return;
  activeView = view;
  for (const listener of viewListeners) listener();
}

export function getActiveView(): EditorView | null {
  return activeView;
}

export function subscribeActiveView(callback: () => void): () => void {
  viewListeners.add(callback);
  return () => {
    viewListeners.delete(callback);
  };
}

export function setActiveDocId(id: string | null): void {
  activeDocId = id;
}

export function getActiveDocId(): string | null {
  return activeDocId;
}

export interface InsertDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  view: EditorView | null;
}

export interface OpenDialogDetail {
  name: EditorDialogName;
  view?: EditorView | null;
}

export function openEditorDialog(
  name: EditorDialogName,
  view?: EditorView | null,
): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<OpenDialogDetail>(OPEN_DIALOG_EVENT, {
      detail: { name, view: view ?? activeView },
    }),
  );
}

export type FindAction = "open" | "next" | "prev";

export interface FindEventDetail {
  replace: boolean;
  action: FindAction;
  view?: EditorView | null;
}

export function requestFind(
  replace: boolean,
  view?: EditorView | null,
  action: FindAction = "open",
): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<FindEventDetail>(FIND_EVENT, {
      detail: { replace, action, view: view ?? activeView },
    }),
  );
}
