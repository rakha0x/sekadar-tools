import type { RenderRequest, RenderResponse } from "./render";

self.onmessage = async (event: MessageEvent) => {
  const { seq, text, visual } = event.data as RenderRequest & { seq: number };
  try {
    const { parseMarkdownRaw } = await import("./markdown");
    const { html, headings, hasMath } = await parseMarkdownRaw(text, visual);
    const response: RenderResponse = {
      blocks: [{ hash: "whole", html }],
      headings,
      hasMath,
    };
    (self as unknown as Worker).postMessage({ seq, ok: true, response });
  } catch (error) {
    (self as unknown as Worker).postMessage({
      seq,
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    });
  }
};

export type { RenderRequest, RenderResponse };
