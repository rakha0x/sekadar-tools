import { EditorView, Decoration, type DecorationSet } from "@codemirror/view";
import { StateEffect, StateField } from "@codemirror/state";

export interface FindHighlightPayload {
  matches: { from: number; to: number }[];
  current: number;
}

export const setFindHighlights = StateEffect.define<FindHighlightPayload>();
export const clearFindHighlights = StateEffect.define<null>();

export const findHighlightField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(value, tr) {
    let next = value.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(setFindHighlights)) {
        const marks = effect.value.matches
          .filter((match) => match.to > match.from)
          .map((match, index) =>
            Decoration.mark({
              class: index === effect.value.current ? "cm-find-current" : "cm-find-hit",
            }).range(match.from, match.to)
          );
        next = Decoration.set(marks, true);
      } else if (effect.is(clearFindHighlights)) {
        next = Decoration.none;
      }
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

export const findHighlightStyles = EditorView.baseTheme({
  ".cm-find-hit": {
    backgroundColor: "color-mix(in oklab, var(--primary) 24%, transparent)",
    borderRadius: "2px",
  },
  ".cm-find-current": {
    backgroundColor: "color-mix(in oklab, var(--primary) 55%, transparent)",
    borderRadius: "2px",
    outline: "1px solid var(--ring)",
  },
});

export const findHighlightExtension = [findHighlightField, findHighlightStyles];