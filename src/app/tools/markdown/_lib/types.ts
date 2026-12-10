export type ViewMode = "edit" | "split" | "preview";
export type Root = "workspace" | "secret";

export interface DocMeta {
  id: string;
  title: string;
  root: Root;
  folderId: string | null;
  favorite: boolean;
  createdAt: number;
  updatedAt: number;
  lastOpenedAt: number;
  viewMode: ViewMode;
  editorScroll: number;
  previewScroll: number;
  threads: ReviewThread[]; // local comments; stored in the metadata record
}

export interface DocRecord extends DocMeta {
  text: string; // in-memory only; DB splits meta/text
}

export interface Folder {
  id: string;
  name: string;
  root: Root;
  parentId: string | null;
  createdAt: number;
}

export interface TrashRecord {
  id: string;
  kind: "doc" | "secret-doc";
  deletedAt: number;
  payload: DocRecord | SecretCipher; // secret payload stays encrypted
}

export interface SecretCipher {
  id: string;
  iv: ArrayBuffer;
  data: ArrayBuffer;
}

export interface ReviewComment {
  id: string;
  parentId: string | null;
  author: string;
  body: string;
  createdAt: number;
  editedAt?: number;
}

export interface ReviewAnchor {
  kind: "text" | "media";
  blockIndex: number; // index of top-level block in marked.lexer(text) (excluding `space` tokens)
  blockHash: string; // fnv1a32 hex of the block's raw source
  quote: string; // selected text (text) or element descriptor e.g. "mermaid" | "img:<src>" | "math:<tex>" (media)
  start?: number;
  end?: number; // char offsets inside the block's rendered textContent (text only)
}

export interface ReviewThread {
  id: string;
  anchor: ReviewAnchor;
  resolved: boolean;
  createdAt: number;
  comments: ReviewComment[];
}

export interface VisualSettings {
  codeTheme: "github" | "monokai" | "atom-one" | "dracula" | "solarized" | "nord";
  mathFont: "computer-modern" | "serif";
  mermaidTheme: "default" | "neutral" | "dark" | "forest" | "base";
  mermaidStyle: "classic" | "handDrawn"; // maps to mermaid `look`
  emojiSkinTone: 0 | 1 | 2 | 3 | 4 | 5; // 0 = none, 1–5 = U+1F3FB..U+1F3FF
}

export interface UiState {
  direction: "ltr" | "rtl";
  scrollSync: boolean;
  sidebarOpen: boolean;
  sidebarWidth: number;
  sidebarFilter: "all" | "recent" | "favs";
  outlineOpen: boolean;
  outlineWidth: number;
  findDocked: boolean;
  splitRatio: number; // 0.2..0.8
}

export const DEFAULT_UI_STATE: UiState = {
  direction: "ltr",
  scrollSync: true,
  sidebarOpen: true,
  sidebarWidth: 288,
  sidebarFilter: "all",
  outlineOpen: false,
  outlineWidth: 340,
  findDocked: false,
  splitRatio: 0.5,
};

export const DEFAULT_VISUAL_SETTINGS: VisualSettings = {
  codeTheme: "github",
  mathFont: "computer-modern",
  mermaidTheme: "default",
  mermaidStyle: "classic",
  emojiSkinTone: 0,
};
