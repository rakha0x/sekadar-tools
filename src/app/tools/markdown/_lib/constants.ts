export const DB_NAME = "markdown-workspace";
export const DB_VERSION = 1;

export const LS = {
  ui: "md.ui.v1", // UiState JSON
  visual: "mdv.visualSettings.v1", // VisualSettings JSON
  openTabs: "md.openTabs", // string[] of doc ids
  activeTab: "md.activeTab",
  untitledCounter: "md.untitledCounter",
  seenReleaseNotes: "md.seenReleaseNotes", // version string
  mediaConsent: "md.consent.media", // "1"
  krokiConsent: "md.consent.kroki", // "1"
  exportAppearance: "md.exportAppearance", // "light" | "dark"
} as const;

export const LIMITS = {
  importFileBytes: 10 * 1024 * 1024,
  binarySniffBytes: 8 * 1024,
  trashDays: 30,
  githubTokens: 50,
  githubTokenNameChars: 60,
  mediaSourceBytes: 25 * 1024 * 1024,
  mediaImageBytes: 300 * 1024,
  mediaGifBytes: 5 * 1024 * 1024,
  mediaVideoBytes: 10 * 1024 * 1024,
  snapshotChars: 8_000_000,
  snapshotInlineBytes: 3_000, // >= this => stored via Worker
  snapshotTtlDays: 90,
  liveMessageBytes: 8 * 1024 * 1024,
  liveParticipants: 64,
  livePresenceStaleMs: 45_000,
  liveJoinWaitMs: 8_000,
  liveHostGraceMs: 10_000,
  stlSourceBytes: 2 * 1024 * 1024,
  stlVertices: 300_000,
  workerRenderThreshold: 50_000, // chars
  workerRenderTimeoutMs: 12_000,
  tableMaxCustom: 20,
  findHistory: 10,
} as const;

export const RENDER_DEBOUNCE_MS = {
  normal: 100,
  large: 160,
  huge: 240,
} as const; // <50k, 50k–250k, >250k chars

export const SHARE_BASE = process.env.NEXT_PUBLIC_MARKDOWN_SHARE_URL ?? "";
export const APP_VERSION = "1.0.0";
