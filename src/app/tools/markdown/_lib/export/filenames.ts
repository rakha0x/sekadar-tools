/**
 * File-name helpers for the export pipeline.
 */

/**
 * Turn an arbitrary document title into a safe file name.
 * - falls back to "document" for a blank title
 * - replaces the characters `[ \ / : * ? " < > | ]` and any control chars with `_`
 * - caps the result at 120 characters
 */
export function sanitizeFilename(title: string): string {
  let name = title.trim() || "document";
  name = name
    .replace(/[\\/:*?"<>|]/g, "_")
    .replace(/[\u0000-\u001f\u007f]/g, "_");
  if (name.length > 120) name = name.slice(0, 120);
  return name.trim() || "document";
}

/**
 * Trigger a browser download of `blob` named `name`.
 * Uses an object URL and a temporary anchor, then revokes the URL.
 */
export function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Give the download a moment to start before releasing the URL.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
