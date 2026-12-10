import { LS, LIMITS, SHARE_BASE } from "../constants";
import { toast } from "@/components/ui/toast";

export class MediaError extends Error {
  code: "consent" | "too-large" | "unsupported" | "network";
  constructor(
    code: "consent" | "too-large" | "unsupported" | "network",
    message?: string,
  ) {
    super(message ?? code);
    this.name = "MediaError";
    this.code = code;
  }
}

const STILL_IMAGE_TYPES: Record<string, true> = {
  "image/png": true,
  "image/jpeg": true,
  "image/webp": true,
};
const VIDEO_TYPES: Record<string, true> = {
  "video/mp4": true,
  "video/webm": true,
  "video/ogg": true,
};

// Single-flight queue: uploads run one at a time, in call order.
let uploadChain: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const next = uploadChain.then(task);
  uploadChain = next.catch(() => undefined);
  return next;
}

// Consent UI lives in _components (React) and cannot be statically imported
// from this pure library without inverting the layering (_lib -> _components)
// and creating an import cycle (the dialog itself triggers uploads).
// The dialog host registers its requester; absent registration = declined.
export type MediaConsentRequester = () => Promise<boolean>;
let consentRequester: MediaConsentRequester | null = null;

export function setMediaConsentRequester(fn: MediaConsentRequester | null): void {
  consentRequester = fn;
}

function readMediaConsent(): string | null {
  try {
    return localStorage.getItem(LS.mediaConsent);
  } catch {
    return null;
  }
}

function loadImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  const { promise, resolve, reject } = Promise.withResolvers<HTMLImageElement>();
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () =>
    reject(new MediaError("unsupported", "Could not decode the image."));
  img.src = url;
  return promise.finally(() => URL.revokeObjectURL(url));
}

function canvasToWebp(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob> {
  const { promise, resolve, reject } = Promise.withResolvers<Blob>();
  canvas.toBlob(
    (blob) =>
      blob
        ? resolve(blob)
        : reject(new MediaError("unsupported", "Could not encode the image.")),
    "image/webp",
    quality,
  );
  return promise;
}

function drawScaled(
  img: HTMLImageElement,
  width: number,
  height: number,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new MediaError("unsupported", "Could not render the image.");
  }
  ctx.drawImage(img, 0, 0, width, height);
  return canvas;
}

/**
 * Compress a still image to at most `LIMITS.mediaImageBytes` of WebP:
 * draw to a canvas with a max edge of 2048 px, step quality 0.85 → 0.4 in
 * 0.1 increments, then scale the canvas by 0.8 and start over. Throws a
 * "too-large" error once the shortest edge would drop below 320 px.
 */
async function compressStillImage(file: Blob): Promise<Blob> {
  const img = await loadImage(file);
  let width = img.naturalWidth;
  let height = img.naturalHeight;
  if (!width || !height) {
    throw new MediaError("unsupported", "Could not decode the image.");
  }

  const maxEdge = Math.max(width, height);
  if (maxEdge > 2048) {
    const scale = 2048 / maxEdge;
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }
  let canvas = drawScaled(img, width, height);

  for (let step = 0; ; step += 1) {
    const quality = 0.85 - 0.1 * step;
    const blob = await canvasToWebp(canvas, quality);
    if (blob.size <= LIMITS.mediaImageBytes) return blob;
    if (quality < 0.4 - 1e-9) {
      const nextWidth = Math.floor(width * 0.8);
      const nextHeight = Math.floor(height * 0.8);
      if (Math.min(nextWidth, nextHeight) < 320) {
        throw new MediaError(
          "too-large",
          "The image cannot be reduced to 300 KB or less.",
        );
      }
      width = nextWidth;
      height = nextHeight;
      canvas = drawScaled(img, width, height);
      step = -1; // restart the quality ladder at 0.85
    }
  }
}

/**
 * Upload a media file to the share Worker and return its public URL.
 *
 * - requires `SHARE_BASE` to be configured (else `MediaError("unsupported")`),
 * - asks for consent on first use via the media-consent dialog,
 * - still images above 300 KiB are re-encoded to WebP on a canvas,
 * - GIFs and videos are kept byte-for-byte (5 MiB / 10 MiB caps),
 * - uploads are serialised to one at a time with a progress toast.
 */
export async function uploadMedia(
  file: File | Blob,
  signal?: AbortSignal,
): Promise<{ url: string; kind: "image" | "gif" | "video" }> {
  if (!SHARE_BASE) {
    throw new MediaError(
      "unsupported",
      "Media upload needs NEXT_PUBLIC_MARKDOWN_SHARE_URL",
    );
  }

  if (readMediaConsent() !== "1") {
    const allowed = consentRequester ? await consentRequester() : false;
    if (!allowed) {
      throw new MediaError(
        "consent",
        "Media upload needs your consent to store files publicly."
      );
    }
  }

  if (file.size > LIMITS.mediaSourceBytes) {
    throw new MediaError("too-large", "Media files up to 25 MB can be uploaded.");
  }

  let kind: "image" | "gif" | "video";
  let payload: Blob;
  let contentType: string;

  if (file.type === "image/gif") {
    if (file.size > LIMITS.mediaGifBytes) {
      throw new MediaError("too-large", "GIF files up to 5 MB can be uploaded.");
    }
    kind = "gif";
    payload = file;
    contentType = file.type;
  } else if (file.type in STILL_IMAGE_TYPES) {
    kind = "image";
    if (file.size <= LIMITS.mediaImageBytes) {
      payload = file;
      contentType = file.type;
    } else {
      payload = await compressStillImage(file);
      contentType = "image/webp";
    }
  } else if (file.type in VIDEO_TYPES) {
    if (file.size > LIMITS.mediaVideoBytes) {
      throw new MediaError("too-large", "Video files up to 10 MB can be uploaded.");
    }
    kind = "video";
    payload = file;
    contentType = file.type;
  } else {
    throw new MediaError(
      "unsupported",
      "Only PNG, JPEG, WebP and GIF images, and MP4, WebM or OGG videos, can be uploaded.",
    );
  }

  return enqueue(async () => {
    const toastId = toast({ title: "Uploading media…", variant: "progress" });
    try {
      const response = await fetch(`${SHARE_BASE}/api/media`, {
        method: "PUT",
        headers: { "Content-Type": contentType },
        body: payload,
        signal,
      });
      if (!response.ok) {
        throw new MediaError(
          "network",
          `Media upload failed (status ${response.status}).`,
        );
      }
      const data = (await response.json()) as { url?: string };
      if (typeof data.url !== "string" || data.url.length === 0) {
        throw new MediaError("network", "Media upload returned no URL.");
      }
      toast.update(toastId, {
        title: "Media uploaded",
        description: data.url,
        variant: "success",
      });
      return { url: data.url, kind };
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        throw error;
      }
      toast.update(toastId, {
        title: "Media upload failed",
        description:
          error instanceof Error ? error.message : "Check your connection and try again.",
        variant: "error",
      });
      throw error;
    }
  });
}
