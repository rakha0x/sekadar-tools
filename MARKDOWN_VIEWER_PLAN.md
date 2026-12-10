# Markdown tool: rename `markdown-previewer` → `markdown` and implement the full Markdown Viewer feature set

## Context

Ask: (1) study https://markdownviewer.pages.dev/ (upstream: github.com/ThisIs-Developer/Markdown-Viewer, Apache-2.0, vanilla JS) and implement **all** its features in this repo's Markdown tool; (2) rename the tool from "Markdown Previewer" to "Markdown" (route, folder, component, registry title, metadata).

Current state (read this session): `src/app/tools/markdown-previewer/{page.tsx,markdown-previewer-tool.tsx}` is a 244-line textarea + `marked` + hand-rolled DOMParser sanitizer. Registered in `src/lib/tools.ts` (title "Markdown Previewer", href `/tools/markdown-previewer`), precached in `public/sw.js` (`CACHE_NAME = "sekadartools-v2"`). Stack: Next 16.5.1 App Router + Turbopack, React 19.2, Tailwind 4, shadcn `base-nova` on `@base-ui/react`, lucide, `marked` 18. Tools = server `page.tsx` (metadata) + client `<slug>-tool.tsx` (`"use client"`). Accent colour `#c5030c`. Working tree already has uncommitted edits in other tools (`workbench.tsx` is untracked) — do NOT touch or revert them.

Decisions already made by the user (do not re-ask):
- Backend: **Cloudflare Worker in this repo** (`workers/markdown-share/`) provides Share Snapshot storage (KV), media storage (KV) and Live Share (Durable Object WebSocket). Client reads base URL from `NEXT_PUBLIC_MARKDOWN_SHARE_URL`.
- Diagrams: client-side wherever possible; **PlantUML only via Kroki** (`https://kroki.io`) behind an explicit first-use consent dialog.
- Editor engine: **CodeMirror 6**.
- UI language: **English only; no language switcher** (upstream "Switch language" and `?lang=` are intentionally dropped).

Intentionally excluded upstream features (desktop-only / not visible on the web build): Neutralino desktop app, Linked Workspace (Link file/folder), Docker, "Open vault folder", localized starter pages.

## Naming (apply everywhere, clean cutover, no alias/redirect)

| Old | New |
|---|---|
| dir `src/app/tools/markdown-previewer/` | `src/app/tools/markdown/` |
| `markdown-previewer-tool.tsx` / `MarkdownPreviewerTool` | `markdown-tool.tsx` / `MarkdownTool` |
| `MarkdownPreviewerPage` | `MarkdownPage` |
| route `/tools/markdown-previewer` | `/tools/markdown` |
| registry title "Markdown Previewer" | "Markdown" |
| metadata title "Markdown Previewer" | "Markdown" |

Verification of cutover: `grep -rIn -i "markdown-previewer\|markdown previewer\|MarkdownPreviewer" src public` returns nothing (`tsconfig.tsbuildinfo` is a generated artifact; ignore).

## Architecture

All tool code lives in private folders under `src/app/tools/markdown/` (Next `_folder` convention, verified in `node_modules/next/dist/docs/app/getting-started/project-structure.md`). No other tool imports from it.

```
src/app/tools/markdown/
  page.tsx                     server; metadata; renders <MarkdownTool/>
  markdown-tool.tsx            "use client"; next/dynamic(() => import("./_components/workspace"), { ssr:false, loading: skeleton })
  _lib/types.ts                shared types (verbatim contract below)
  _lib/constants.ts            limits and storage keys (verbatim contract below)
  _lib/storage/*               slice A
  _lib/render/*                slice C
  _lib/diagrams/*              slice D
  _lib/editor/*                slice B
  _lib/export/*, _lib/share/*  slice E
  _lib/live/*                  slice H
  _lib/comments/*              slice I
  _lib/import/*, _lib/media/*  slice G
  _lib/emoji/*                 slice B
  _content/welcome.ts, release-notes.ts   string constants (no .md loader exists)
  _components/*                UI per slice; workspace.tsx = slice J
workers/markdown-share/        slice F (separate package, own package.json, tsconfig, wrangler.toml)
```

`next/dynamic` with `ssr:false` MUST sit in the client file `markdown-tool.tsx` (docs: not allowed in Server Components). Everything touching `window`, IndexedDB, CodeMirror, mermaid, three, leaflet is only reachable through that dynamic import. Heavy renderers (mermaid, viz, d2, vega, wavedrom, markmap, leaflet, three, abcjs, jspdf, html-to-image, katex) are loaded with `await import()` on first use only.

### New dependencies (exact names; install once in Phase 0 with `npm install`)

Runtime: `codemirror @codemirror/state @codemirror/view @codemirror/commands @codemirror/search @codemirror/language @codemirror/lang-markdown @codemirror/language-data yjs y-codemirror.next y-protocols lib0 marked-footnote marked-alert marked-highlight marked-katex-extension katex highlight.js dompurify yaml gemoji mermaid @viz-js/viz @terrastruct/d2 vega vega-lite vega-embed wavedrom markmap-lib markmap-view d3 leaflet topojson-client three abcjs html-to-image jspdf fflate idb`
Types (devDependencies): `@types/leaflet @types/topojson-client @types/three @types/d3` (`dompurify` 3.x ships its own types).
Worker package (`workers/markdown-share/package.json`): dev deps `wrangler @cloudflare/workers-types typescript`; runtime dep `lib0` only if the DO decodes varints (it does not — see protocol).
Versions checked on npm today: dompurify 3.5.1, katex 0.19.1, mermaid 12.4.1, @viz-js/viz 3.32.0, @terrastruct/d2 0.3.0, vega-embed 7.4.1, wavedrom 3.11.1, markmap-lib/view 0.18.13, leaflet 1.9.4, three 0.187.0, abcjs 6.7.3, codemirror 6.0.2, html-to-image 1.11.13, jspdf 4.2.1, fflate 0.8.4, idb 8.0.4, yjs 13.6.33, y-codemirror.next 0.3.6, gemoji 8.1.0, marked-footnote 1.4.0, marked-alert 2.1.2, marked-katex-extension 5.1.13, marked-highlight 2.2.4. `marked` stays at the installed ^18.0.4 (verify each `marked-*` extension accepts marked 18 peer range after install; if a peer-dependency conflict appears, do NOT use `--legacy-peer-deps`; instead replace that extension with a ~30-line local `marked` extension in `_lib/render/extensions.ts`).

UI primitives via `npx shadcn@latest add dialog dropdown-menu context-menu popover tooltip switch select scroll-area separator` (style `base-nova`, writes into `src/components/ui/`). Toasts: write `src/components/ui/toast.tsx` on `@base-ui/react/toast` (exports `<ToastProvider/>`, `toast({ title, description?, variant?: "info"|"success"|"error"|"progress", progress?: number }): id`, `toast.update(id, …)`, `toast.dismiss(id)`); mount `<ToastProvider/>` inside the tool workspace only. If `shadcn add` cannot reach the registry, hand-write the wrappers over `@base-ui/react/{dialog,menu,context-menu,popover,tooltip,switch,select,scroll-area,separator}` following the style of `src/components/ui/tabs.tsx`.

## Shared contracts (write verbatim in Phase 0; all slices import these)

`_lib/constants.ts`
```ts
export const DB_NAME = "markdown-workspace";
export const DB_VERSION = 1;
export const LS = {
  ui: "md.ui.v1",                 // UiState JSON
  visual: "mdv.visualSettings.v1",// VisualSettings JSON
  openTabs: "md.openTabs",        // string[] of doc ids
  activeTab: "md.activeTab",
  untitledCounter: "md.untitledCounter",
  seenReleaseNotes: "md.seenReleaseNotes", // version string
  mediaConsent: "md.consent.media",        // "1"
  krokiConsent: "md.consent.kroki",        // "1"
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
  snapshotInlineBytes: 3_000,       // >= this => stored via Worker
  snapshotTtlDays: 90,
  liveMessageBytes: 8 * 1024 * 1024,
  liveParticipants: 64,
  livePresenceStaleMs: 45_000,
  liveJoinWaitMs: 8_000,
  liveHostGraceMs: 10_000,
  stlSourceBytes: 2 * 1024 * 1024,
  stlVertices: 300_000,
  workerRenderThreshold: 50_000,    // chars
  workerRenderTimeoutMs: 12_000,
  tableMaxCustom: 20,
  findHistory: 10,
} as const;
export const RENDER_DEBOUNCE_MS = { normal: 100, large: 160, huge: 240 } as const; // <50k, 50k–250k, >250k chars
export const SHARE_BASE = process.env.NEXT_PUBLIC_MARKDOWN_SHARE_URL ?? "";
export const APP_VERSION = "1.0.0";
```

`_lib/types.ts`
```ts
export type ViewMode = "edit" | "split" | "preview";
export type Root = "workspace" | "secret";
export interface DocMeta {
  id: string; title: string; root: Root; folderId: string | null;
  favorite: boolean; createdAt: number; updatedAt: number; lastOpenedAt: number;
  viewMode: ViewMode; editorScroll: number; previewScroll: number;
  threads: ReviewThread[];            // local comments; stored in the metadata record
}
export interface DocRecord extends DocMeta { text: string }   // in-memory only; DB splits meta/text
export interface Folder { id: string; name: string; root: Root; parentId: string | null; createdAt: number }
export interface TrashRecord {
  id: string; kind: "doc" | "secret-doc"; deletedAt: number;
  payload: DocRecord | SecretCipher;  // secret payload stays encrypted
}
export interface SecretCipher { id: string; iv: ArrayBuffer; data: ArrayBuffer }
export interface ReviewComment { id: string; parentId: string | null; author: string; body: string; createdAt: number; editedAt?: number }
export interface ReviewAnchor {
  kind: "text" | "media";
  blockIndex: number;     // index of top-level block in marked.lexer(text) (excluding `space` tokens)
  blockHash: string;      // fnv1a32 hex of the block's raw source
  quote: string;          // selected text (text) or element descriptor e.g. "mermaid" | "img:<src>" | "math:<tex>" (media)
  start?: number; end?: number; // char offsets inside the block's rendered textContent (text only)
}
export interface ReviewThread { id: string; anchor: ReviewAnchor; resolved: boolean; createdAt: number; comments: ReviewComment[] }
export interface VisualSettings {
  codeTheme: "github" | "monokai" | "atom-one" | "dracula" | "solarized" | "nord";
  mathFont: "computer-modern" | "serif";
  mermaidTheme: "default" | "neutral" | "dark" | "forest" | "base";
  mermaidStyle: "classic" | "handDrawn";   // maps to mermaid `look`
  emojiSkinTone: 0 | 1 | 2 | 3 | 4 | 5;     // 0 = none, 1–5 = U+1F3FB..U+1F3FF
}
export interface UiState {
  direction: "ltr" | "rtl"; scrollSync: boolean; sidebarOpen: boolean; sidebarWidth: number;
  sidebarFilter: "all" | "recent" | "favs"; outlineOpen: boolean; outlineWidth: number;
  findDocked: boolean; splitRatio: number; // 0.2..0.8
}
```
Defaults: `direction:"ltr", scrollSync:true, sidebarOpen:true, sidebarWidth:288, sidebarFilter:"all", outlineOpen:false, outlineWidth:340, findDocked:false, splitRatio:0.5`; `VisualSettings` defaults `github, computer-modern, default, classic, 0`.

Cross-slice function contracts (exact signatures; a slice may add exports but must not change these):
```ts
// slice A  _lib/storage/workspace-store.ts  (external store; consume with useSyncExternalStore)
export interface WorkspaceState { ready: boolean; docs: Record<string, DocMeta>; folders: Record<string, Folder>; privateMode: boolean; secretUnlocked: boolean; secretExists: boolean; saving: boolean }
export const workspace: {
  subscribe(cb: () => void): () => void; getSnapshot(): WorkspaceState;
  init(): Promise<void>;
  getText(id: string): Promise<string>;
  setText(id: string, text: string): void;                 // debounced 400ms persist; no-op persistence in privateMode
  createDoc(o: { title?: string; text?: string; root?: Root; folderId?: string | null }): Promise<string>;
  updateMeta(id: string, patch: Partial<Omit<DocMeta, "id">>): void;
  duplicate(id: string): Promise<string>;
  moveDocs(ids: string[], folderId: string | null, root: Root): Promise<void>;
  createFolder(name: string, parentId: string | null, root: Root): Promise<string>;
  renameFolder(id: string, name: string): void;
  deleteDocs(ids: string[]): Promise<void>;                 // -> trash
  deleteFolder(id: string): Promise<void>;                  // docs inside move to root of same Root, then folders removed
  setPrivateMode(on: boolean): void;                        // session only, never persisted
  unlockSecret(password: string): Promise<boolean>; createSecret(password: string): Promise<void>; lockSecret(): void; resetSecret(): Promise<void>;
  resetAll(): Promise<void>;
  listTrash(): Promise<TrashRecord[]>; restoreTrash(ids: string[]): Promise<void>; purgeTrash(ids: string[] | "all"): Promise<void>;
  exportBackup(opts: { includeSecret: boolean }): Promise<Blob>; importBackup(file: File): Promise<void>; // replaces workspace
  storageUsage(): Promise<{ usage: number; quota: number; normalDocs: number; secretDocs: number }>;
};
export function naturalCompare(a: string, b: string): number;  // Intl.Collator(undefined,{numeric:true,sensitivity:"base"}).compare
// slice C  _lib/render/render.ts
export function renderMarkdown(text: string, v: VisualSettings): Promise<{ html: string; headings: HeadingInfo[]; hasMath: boolean }>; // sanitized HTML; worker for > LIMITS.workerRenderThreshold
export interface HeadingInfo { level: 1|2|3|4|5|6; text: string; id: string; line: number } // id = GitHub slug w/ -1,-2 suffix, unicode kept
export function buildToc(text: string, o: TocOptions): string;
export interface TocOptions { minLevel: number; maxLevel: number; style: "bullet" | "numbered" | "plain"; normalize: boolean; collapsible: boolean }
// slice D  _lib/diagrams/enhance.ts
export function enhancePreview(root: HTMLElement, v: VisualSettings, o: { theme: "light" | "dark"; signal?: AbortSignal }): Promise<void>;
export function prepareForExport(root: HTMLElement, theme: "light" | "dark"): Promise<HTMLElement>; // detached deep clone: diagrams as inline SVG, maps/STL/ABC canvas → <img data:>, controls removed
// slice B  _components/editor.tsx
export interface EditorHandle { view: EditorView; focus(): void; getSelection(): string; replaceSelection(t: string): void; scrollTo(ratio: number): void }
// props: { docId; initialText; readOnly; direction; extensions?: Extension[]; onChange(text:string):void; onScrollRatio(r:number):void; onCursorLine(line:number):void; ref }
// slice E  _lib/export/*, _lib/share/*
export function exportMarkdown(title: string, text: string): void;
export function exportHtml(o: { title: string; text: string; previewRoot: HTMLElement; appearance: "light" | "dark" }): Promise<void>;
export function exportPng(o: { title: string; previewRoot: HTMLElement; appearance: "light" | "dark"; signal: AbortSignal; onProgress(p:number):void }): Promise<void>;
export function exportPdf(o: { mode: "standard" | "rendered"; title: string; previewRoot: HTMLElement; appearance: "light" | "dark"; signal: AbortSignal; onProgress(p:number):void }): Promise<void>;
export function createSnapshot(o: { title: string; text: string; mode: "view" | "edit" }): Promise<{ url: string; stored: boolean }>;
export function parseShareHash(hash: string): Promise<{ title: string; text: string; mode: "view" | "edit" } | null>;
// slice G  _lib/media/upload.ts
export function uploadMedia(file: File | Blob, signal?: AbortSignal): Promise<{ url: string; kind: "image" | "gif" | "video" }>; // throws MediaError{code:"consent"|"too-large"|"unsupported"|"network"}
export function normalizeToMarkdownFiles(files: File[]): Promise<{ path: string; text: string }[]>;  // 10 MB + null-byte sniff
// slice H  _lib/live/session.ts
export interface LiveSession { role: "host" | "edit" | "view"; roomId: string; ydoc: Y.Doc; ytext: Y.Text; review: Y.Doc; awareness: Awareness; inviteUrl(mode: "edit" | "view"): string; end(): void; leave(): void; onStatus(cb: (s: "connecting" | "live" | "expired" | "ended") => void): () => void }
export function startLive(o: { docId: string; text: string; threads: ReviewThread[]; name: string }): Promise<LiveSession>;
export function joinLive(o: { roomId: string; cap: string; name: string }): Promise<LiveSession>;
```

## Approach (phases; slices inside a phase run in parallel)

### Phase 0 — Foundation (sequential, one agent, must finish first)

1. `git mv src/app/tools/markdown-previewer src/app/tools/markdown`; `git mv …/markdown-previewer-tool.tsx …/markdown-tool.tsx`. (The existing tool file has uncommitted edits — `git mv` keeps them; they are about to be replaced anyway.)
2. Replace `page.tsx` with: `metadata = { title: "Markdown", description: "Local-first Markdown editor with live preview, GitHub-flavored Markdown, math, diagrams, export, and sharing. Runs in your browser." }`, default export `MarkdownPage` returning `<MarkdownTool />`.
3. Replace `markdown-tool.tsx` with a `"use client"` file exporting `MarkdownTool` = `dynamic(() => import("./_components/workspace").then(m => m.Workspace), { ssr: false, loading: () => <WorkspaceSkeleton/> })`. Phase 0 ships `_components/workspace.tsx` as a minimal placeholder exporting `Workspace` that renders `<ToolDetailHeader title="Markdown" …/>` only (slice J replaces it). Delete the old `sanitizeRenderedHtml`, `sampleMarkdown`, and the `100% client-side` badge.
4. `src/lib/tools.ts`: the entry becomes `{ title: "Markdown", description: "Write Markdown with live preview, diagrams, math, export, and sharing. Local-first workspace in your browser.", href: "/tools/markdown", icon: FileText, category: "Text & Data", tags: ["Markdown", "Editor", "Preview", "Docs"], isNew: true }`.
5. `public/sw.js`: `CACHE_NAME = "sekadartools-v3"` (bump forces old precache of the removed route to be dropped in `activate`), PRECACHE `"/tools/markdown-previewer"` → `"/tools/markdown"`.
6. `src/app/layout.tsx` footer second line: replace "All tools run entirely in your browser. No data is sent to any server." with "Tools run in your browser. Optional network features (such as Markdown sharing) are opt-in." — the old sentence becomes false once Share/Live Share exist.
7. `npm install` (runtime + types lists above), `npx shadcn@latest add …`, create `src/components/ui/toast.tsx`.
8. Write `_lib/constants.ts`, `_lib/types.ts` exactly as in "Shared contracts". Create empty-export stub files for every contract function listed (each `throw new Error("not implemented")` is NOT allowed to remain at the end — slices replace them; stubs exist only so parallel slices compile against signatures).
9. Write `_content/welcome.ts` (`export const welcomeMarkdown: string`) — title front-matter `Welcome to Markdown`, and sections mirroring the upstream sample: Key Features, Code with Syntax Highlighting (`js`), Mathematical Expressions (inline `$E=mc^2$`, display derivative/sum), Mermaid flowchart + sequence diagram, Task list, feature table, multi-row-header table (`<thead>` with two rows via HTML), Text formatting (strikethrough, bold, italic, `==highlight==`, `<u>`, `H~2~O`, `x^2^`, `<kbd>`, `<abbr>`), alignment, nested lists, links/images, blockquote, alerts (all five), footnote, definition list, one fenced example each for `graphviz`, `d2`, `vega-lite`, `wavedrom`, `markmap`, `geojson`, `stl` (tiny ASCII cube), `abc`, `plantuml`. Write `_content/release-notes.ts` (`export const releaseNotesMarkdown`, header "Release Notes: 1.0.0" listing the feature areas).
10. Gate: `npm run lint` and `npx tsc --noEmit` pass; `/tools/markdown` renders the placeholder; the grep in "Naming" is clean.

### Phase 1 — parallel slices (A, B, C, D, F, G). Each slice owns only its listed paths.

#### Slice A — Workspace storage, Secret Workspace, Trash, Backup (`_lib/storage/*`)

- `db.ts`: `idb` `openDB(DB_NAME, DB_VERSION)` with stores `documents` (keyPath `id`, holds `DocMeta` incl. `threads`), `contents` (keyPath `id`, `{id,text}`), `folders` (keyPath `id`), `secretRecords` (keyPath `id`, `SecretCipher`; plus fixed id `__folders__` holding the encrypted folder list), `trash` (keyPath `id`), `metadata` (key-value: `vaultId`, `secretManifest`, `githubTokens`).
- `workspace-store.ts`: implements the `workspace` contract. State kept in memory; every mutation updates the snapshot object immutably and notifies subscribers. `init()` loads all `documents`+`folders`, purges trash records where `kind` valid and `now - deletedAt > 30 d` (records that fail shape validation are kept untouched), and creates the built-in first-run doc from `welcomeMarkdown` only when `documents` is empty and `localStorage[LS.seenReleaseNotes]` is unset. `setText` debounces 400 ms per id, sets `saving:true` until flush, writes `contents` and bumps `updatedAt`; while `privateMode` is true no `put/add/delete` is issued to IndexedDB or localStorage for documents (state stays in memory). Untitled naming: `Untitled N` using `LS.untitledCounter`.
- `deleteFolder(id)`: collect descendants; move every doc whose `folderId` is in the tree to `folderId:null` (same root); delete folder records. `deleteDocs` moves records into `trash` (secret docs stay encrypted).
- `secret.ts`: password → PBKDF2-SHA-256, 310 000 iterations, 16-byte random salt → AES-GCM 256 key (`crypto.subtle`). `createSecret` stores `secretManifest = { salt, verifier: encrypt("md-secret-v1") }`. `unlockSecret` derives key, decrypts verifier; wrong password returns `false`. Each secret doc and the folder list are JSON `{meta, text}` / `{folders}` encrypted with a fresh 12-byte IV; key lives only in module memory; reload ⇒ locked. `resetSecret()` deletes `secretRecords` and the manifest. Secret docs appear in `docs` (with `root:"secret"`) only while unlocked; `lockSecret()` removes them from state.
- `backup.ts` (`fflate` `zipSync`/`unzipSync`): ZIP layout `manifest.json` `{ version:1, vaultId, folders:Folder[], docs:{ id, path, meta:Omit<DocMeta,"threads">, threads }[], secret?: { manifest, records: base64[] } }` plus `Workspace/<folder path>/<title>.md` files (title sanitized `[\\/:*?"<>|]`→`_`, duplicates get ` (2)`). `importBackup` validates `version===1`, then clears and re-populates `documents/contents/folders` (and secret records when present) — no merge. Trash, history are never included. `storageUsage` uses `navigator.storage.estimate()`.
- Exports also `buildFolderZip(folderId)` and `buildDocsZip(ids)` returning `Blob` (same path rule) for Explorer actions.
- Reuse nothing from existing code (no storage layer exists). Error handling: IndexedDB open failure (e.g. Firefox private mode) ⇒ `init()` rejects with `StorageUnavailableError`; slice J shows a blocking dialog and runs the workspace as privateMode-only.

#### Slice B — Editor, formatting toolbar, find/replace, slash menu, insert dialogs (`_lib/editor/*`, `_lib/emoji/*`, `_components/editor*.tsx`, `_components/toolbar*.tsx`, `_components/dialogs/{link,image,table,reference,alert,symbols,emoji}.tsx`, `_components/find-panel.tsx`)

- `editor.tsx` implements `EditorHandle`: CodeMirror 6 `EditorView` with `lineNumbers()`, `lineWrapping`, `history()`, `markdown({ codeLanguages: languages })`, `drawSelection`, `EditorView.contentAttributes.of({ dir })` for direction, a theme extension bound to Tailwind CSS variables (light/dark from `useTheme().resolvedTheme` in `@/components/theme-provider`), keymap: Mod-z/Mod-Shift-z/Mod-y (history), Tab = insert 2 spaces / Shift-Tab = outdent selected lines (`indentWithTab` replaced by custom), Enter list continuation (continue `- `, `* `, `+ `, `1. `, `- [ ] `; empty item exits — use `@codemirror/lang-markdown` `insertNewlineContinueMarkup`), plus every shortcut in the table "Shortcuts" below. A `readOnly` prop sets `EditorState.readOnly` + `EditorView.editable.of(false)`.
- `commands.ts`: pure `(view) => boolean` commands: `toggleWrap("**")`, italic `*`, strike `~~`, inline code `` ` ``, heading 0–6 (replace leading `#`s on the line), blockquote, bullet/numbered list (selected lines or current line, toggle), code block (```` ``` ````), terminal block (```` ```bash ```` with `$ ` prefix lines), horizontal rule `\n---\n`, alignment (wrap in `<div align="left|center|right">…</div>`), case transform (Title/UPPER/lower), clear formatting (strip `*_~\`` `#` `>` list markers on selection), insert date/time (`new Date().toLocaleString("en-US",{ weekday:"long", year:"numeric", month:"long", day:"numeric", hour:"numeric", minute:"2-digit" })`), insert link `[text](url)`, insert image/video, insert table (n cols × m rows, header + separator + body; custom ≤ 20×20 where rows include header), insert reference `[text][ref]` + definition `[ref]: url` appended at end, alert `> [!NOTE]\n> text`, symbols/entities, emoji `:shortcode:`.
- Shortcuts (Mod = Ctrl/Cmd): Bold Mod-b, Italic Mod-i, Link Mod-k, Strike Alt-Shift-5, Inline code Mod-Shift-`, Clear formatting Mod-\, Heading 0–6 Mod-0..6, Code block Ctrl-Shift-k / Mod-Alt-c, Blockquote Ctrl-Shift-q / Mod-Alt-q, Numbered list Ctrl-Shift-[ / Mod-Alt-o, Bullet list Ctrl-Shift-] / Mod-Alt-u, Find Mod-f, Replace Mod-h, Next/prev result F3 / Shift-F3. Workspace-level shortcuts (Mod-e, Mod-Shift-l, Mod-,, Mod-Shift-s, Mod-Shift-c, Mod-p, Mod-o, Mod-s, Alt-Shift-t/w, F11) are slice J's.
- `slash-menu.ts`: CM `ViewPlugin` + React popup. Opens only when the char typed is `/` at column 0 of a line, not during IME composition (`view.composing`), not inside a code fence. Filters by typed query; ArrowUp/Down, Enter run, Escape closes; closes on selection change away from the line. Commands: Heading 1–6, Paragraph, Bulleted list, Numbered list, Task list, Quote, Divider, Code block, Terminal block, Math block (`$$\n\n$$`), Link, Reference, Date/time, Alert (opens alert dialog), Table (opens table dialog), Diagram (opens diagram dialog), Image/Media (opens image dialog). Popup positions via `view.coordsAtPos`, flips above when space below < 240 px.
- `find-engine.ts` (pure, no DOM): `findAll(text, q: { find:string; caseSensitive:boolean; wholeWord:boolean; regex:boolean; selection?:[number,number]; scope: "all"|"heading"|"code"|"mermaid"|"math" }): { from:number; to:number }[]`. Scope uses `marked.lexer(text)` token raw offsets (accumulate `token.raw.length`): `heading`→heading tokens, `code`→`code` tokens whose lang isn't mermaid, `mermaid`→code tokens with lang `mermaid`, `math`→text matching `$$…$$` or `code` lang `math`. `replaceAll(text, matches, replacement, { regex, preserveCase })`: regex mode expands `$1`/`$<name>`/`$&` by re-executing the compiled RegExp on each matched substring; preserveCase maps ALLCAPS→upper, Capitalized→capitalize first, lower→lower. Scope guard: a replacement that would change count of `$$` delimiters or a ```` ```mermaid ```` opener within the touched scope is rejected with message "Replacement would break a math or Mermaid block" (no partial apply). Diff preview data = list of `{ line, before, after }` capped at 200 rows.
- `find-panel.tsx`: floating panel (drag handle; position clamped to viewport; "Reset Position" button), dock toggle (`UiState.findDocked`), toggles Match Case / Whole Word / Regex / Find in Selection / Preserve Case / Wrap Around, Advanced Options (scope select), prev/next, Replace, Replace All → opens "Diff preview" dialog with "Commit Replacements". History arrays (max `LIMITS.findHistory` each, in memory) navigated with ArrowUp/Down in the inputs. Editor highlights via a `StateField<DecorationSet>` (`Decoration.mark` class `cm-find-hit`, current hit `cm-find-current`); preview highlights via `CSS.highlights` (`new Highlight(...ranges)`, name `md-find`) over text nodes of the preview root, styled with `::highlight(md-find)`; SVG-internal text is skipped.
- `emoji/`: `catalog.ts` builds categories from `gemoji` (`gemoji` default export array: fields `emoji, names, tags, description, category` — verify field names and the skin-tone flag after install; skin tone = append U+1F3FB+(n−1) when the entry supports it). Dialog: category tabs (Smileys & Emotion, People & Body, Animals & Nature, Food & Drink, Travel & Places, Activities, Objects, Symbols, Flags), search across names/aliases/tags/char, multi-select tray, "Copy selected", "Insert" (inserts `:shortcode:` for chosen alias or emoji char when none). No network; unlike upstream, emoji come from the bundled `gemoji` data (no GitHub image fetch), so no retry UI exists.
- Dialogs: link (text + url, edit existing when selection is inside a link), image/GIF/video (tabs URL | Upload; Upload uses `uploadMedia` from slice G; inserts `![alt](url)` or `<video controls src="…"></video>`; paste/drop of image or video files into the editor uses the same pipeline and shows a progress toast; insertion is cancelled if `docId` changed during upload), table (8×8 hover grid with arrow-key navigation + "Custom table…" numeric inputs 1–20), reference, alert (5 types), symbols & HTML entities (searchable grid; inserts `&name;` or the character), date/time, emoji.
- Editor context menu (`@/components/ui/context-menu`): New file, Cut/Copy/Paste/Select All (disabled when read-only), plus document actions the workspace injects via a prop `contextItems`. Paste inserts text only (no rich→Markdown conversion). Mobile: toolbar scrolls horizontally.
- `Direction` toggle sets `dir="rtl"` on editor content and preview root and `text-align` start.

#### Slice C — Markdown render pipeline, Preview, Outline/TOC, Preview Styling, rich copy (`_lib/render/*`, `_components/preview.tsx`, `_components/outline-panel.tsx`, `_components/preview-styles.ts`)

- `markdown.ts` builds one `Marked` instance (`new Marked()`; never the global) with `{ gfm:true, breaks:false }` (the old tool used `breaks:true`; upstream follows GFM, so use false) and extensions: `marked-footnote` (multi-paragraph, back refs), `marked-alert` (NOTE/TIP/IMPORTANT/WARNING/CAUTION), `marked-highlight` with `highlight.js` core + languages registered lazily by name (`hljs.getLanguage`; unknown ⇒ no highlight; `mermaid|plantuml|d2|graphviz|dot|vega-lite|vegalite|wavedrom|markmap|geojson|topojson|stl|abc|math` fences are NOT highlighted and are emitted as `<pre><code class="language-<fence>">` for slice D), `marked-katex-extension` (`throwOnError:false, nonStandard:true` so `$…$`, `$$…$$` work; plus local pre-pass converting `\(…\)`→`$…$`, `\[…\]`→`$$…$$`, and ```` ```math ```` fences→`$$`), and local extensions in `extensions.ts`: superscript `^x^`, subscript `~x~` (single tilde, not `~~`), highlight `==x==`, definition lists (`Term\n: Definition`), emoji shortcodes `:name:`→ unicode via slice B `emoji/catalog` + `VisualSettings.emojiSkinTone`. Heading renderer assigns GitHub-compatible ids (lowercase, drop punctuation except `-` and `_`, spaces→`-`, Unicode letters kept, duplicates `-1`,`-2`).
- YAML front matter: `yaml` `parse`; if the document starts with `---\n…\n---` render a `<table class="md-frontmatter">` (key | value; arrays joined with `, `) before the body; invalid YAML ⇒ render as a `yaml` code block.
- Sanitize with `DOMPurify.sanitize(html, { ADD_TAGS:["video","source","details","summary"], ADD_ATTR:["controls","target","align","start","reversed","data-footnote-ref","data-footnote-backref"], ALLOW_DATA_ATTR:false })` plus a `afterSanitizeAttributes` hook forcing `rel="noopener noreferrer nofollow"` and `target="_blank"` on `<a href>` with `http(s)` URLs, and removing `<video src>` that is not `https:`. DOMPurify needs a DOM, so sanitization always runs on the main thread. This replaces the hand-rolled sanitizer.
- `render.ts`: `renderMarkdown` — ≤ `LIMITS.workerRenderThreshold` chars parse on the main thread; larger documents go to `render.worker.ts` (`new Worker(new URL("./render.worker.ts", import.meta.url), { type: "module" })`, Turbopack-supported per `node_modules/next/dist/docs/app/api-reference/turbopack.md`) which runs `marked` only (no DOMPurify) and returns `{ blocks: {hash, html}[], headings, hasMath }`; main thread caches sanitized HTML per block hash (Map, cap 5 000) and joins. Segmentation is skipped (whole-document parse) when the text contains footnote refs `[^`, reference definitions `^\[[^\]]+\]:\s`, or definition-list lines `^:\s` — they need global context. Worker timeout `LIMITS.workerRenderTimeoutMs`; after 2 consecutive worker failures stop using the worker for the session and render on the main thread (this mirrors upstream and is the only fallback).
- `preview.tsx`: `<article class="md-preview" dir>`; props `{ html, headings, visual, theme, direction, onReady(root), onScrollRatio, scrollRef }`. After setting HTML (`dangerouslySetInnerHTML` is acceptable ONLY because `html` is DOMPurify output) it calls `enhancePreview` (slice D) with an `AbortController` aborted on the next render. Large docs: top-level children get `content-visibility:auto; contain-intrinsic-size:auto 600px`. Patching: when worker segmentation is active, update only changed block elements (keyed by `data-block-hash` set by slice C on each top-level element) instead of replacing `innerHTML`.
- Sync scroll: ratio-based both ways, guarded by a `syncing` flag, enabled when `UiState.scrollSync` and view mode is split; Editor→Preview maps `scrollTop/(scrollHeight−clientHeight)`.
- `preview-styles.ts`: exports `previewCss(visual)` string used by BOTH the live preview (`<style>` injected under `.md-preview`) and HTML export (slice E) — single source. GitHub-like typography via CSS variables for light/dark; hljs token classes (`.hljs-keyword`, `.hljs-string`, `.hljs-comment`, `.hljs-title`, `.hljs-number`, `.hljs-built_in`, `.hljs-attr`, …) coloured from `CODE_THEMES[visual.codeTheme]` (`{ light: Record<string,string>, dark: Record<string,string> }`) — custom CSS vars, NOT `highlight.js/styles/*.css` imports (static CSS imports cannot be switched at runtime). Import `katex/dist/katex.min.css` once in `preview.tsx`. `mathFont: "serif"` adds `.md-preview .katex .mathnormal, .mathit, .mathrm, .textrm, .textit, .mord { font-family: var(--font-aleo), Georgia, serif }`; `computer-modern` adds nothing.
- `toc.ts`: `collectHeadings(text)` via `marked.lexer` (skips code blocks and front matter; `line` = 1-based source line from accumulated `raw`), `buildToc(text, o)` produces GitHub-compatible anchors (same slug function as the renderer — export one `slugger` factory used by both), defaults `minLevel:2, maxLevel:4, style:"bullet", normalize:false, collapsible:false`; `normalize:true` clamps skipped levels (H2→H4 becomes H2→H3); `collapsible` wraps in `<details><summary>Table of contents</summary>…</details>`; `plain` emits text without links.
- `outline-panel.tsx`: right sidebar (default width `UiState.outlineWidth` 340, resizable with pointer + ArrowLeft/Right on the separator, double-click resets), heading tree with collapsible branches + indent guides, header buttons: Copy TOC (copies `buildToc`), TOC settings popover (min/max level selects, style radio, normalize + collapsible switches), Expand/Collapse all, Close. Click or Enter on a heading: in editor/split `view.dispatch({ selection:{anchor:lineStart}, effects: EditorView.scrollIntoView(...) })`; in preview/split scroll the heading element into view; mode is not changed. Keyboard: ArrowUp/Down/Left/Right, Home/End. Empty state "No headings". Works when the doc is read-only.
- Rich copy: on `copy` events inside `.md-preview` (`onCopy`), put `text/html` (selection cloned via `range.cloneContents()`, inline computed styles for font, colour, background, borders, list type/start, code colours; preview controls `[data-md-ui]` removed) and `text/plain` into `event.clipboardData`; with no selection do nothing. Preview contextmenu: Copy, Select All (selects `.md-preview` contents), plus injected items.
- Stats: `computeStats(text)` → `{ words: text.trim().split(/\s+/).filter(Boolean).length, chars: text.length, minutes: Math.max(1, Math.ceil(words/200)) }` (0 min when empty).

#### Slice D — Diagram/chart/map/model/music renderers (`_lib/diagrams/*`, `_components/diagram-shell.tsx`, `_components/dialogs/diagram-insert.tsx`)

- `enhance.ts` (`enhancePreview`, `prepareForExport` per contract): query `pre > code[class*="language-"]`, map fence → renderer, replace the `<pre>` with `<div class="md-diagram" data-md-fence="<fence>" data-md-src="<encodeURIComponent source>">` containing a toolbar `[data-md-ui]` + a render surface; a failed render shows a red inline error box with the message and the original source (never throws out of `enhancePreview`). Also upgrades images and `$…$` already done by KaTeX (no work). Results are cached per `(fence, source hash, visual key, theme)` in a `Map` so keystrokes elsewhere in the doc don't re-render unchanged diagrams. Re-render all diagrams when `theme`/`visual.mermaid*` change.
- Fence → renderer table (all `await import()` lazily): `mermaid` → `mermaid` (`initialize({ startOnLoad:false, securityLevel:"strict", theme: dark ? "dark" : visual.mermaidTheme, look: visual.mermaidStyle })`, `render(uniqueId, src)`); `graphviz`|`dot` → `@viz-js/viz` `instance().then(v => v.renderString(src,{format:"svg"}))`; `d2` → `@terrastruct/d2` (`new D2().compile(src)` then `render(diagram, opts)`; if Turbopack cannot bundle its wasm worker, copy `node_modules/@terrastruct/d2/dist/**/*.wasm` and the worker file to `public/vendor/d2/` and pass their URLs — this is the pre-decided fallback); `vega-lite`|`vegalite` → `vega-embed` (`embed(el, JSON.parse(src), { actions:false, renderer:"svg", theme: dark ? "dark" : undefined })`, `loader` option `http: { }` left default, i.e. data URLs in specs may fetch); `wavedrom` → `wavedrom` (`WaveDrom.RenderWaveForm`/`processAll` equivalent on a detached element; read the installed package's README for the ESM entry); `markmap` → `markmap-lib` `Transformer` + `markmap-view` `Markmap.create(svg, undefined, root)`; `geojson`|`topojson` → `leaflet` (+ `topojson-client` `feature(topology, topology.objects[firstKey])`; `L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap contributors" })`, `fitBounds` of the GeoJSON layer; import `leaflet/dist/leaflet.css`; fix default marker icons by setting `L.Icon.Default.mergeOptions` with imported `leaflet/dist/images/*` asset URLs); `stl` → `three` (`STLLoader` from `three/examples/jsm/loaders/STLLoader.js`, `OrbitControls`; reject sources > `LIMITS.stlSourceBytes` or non-finite coordinates or > `LIMITS.stlVertices` vertices with an inline error; ASCII STL only in the fenced source; modes Solid / Surface-angle (colour by normal·up) / Wireframe via toolbar; dispose geometry/material/renderer on re-render and on unmount via the `AbortSignal`); `abc` → `abcjs` (`renderAbc`, `synth.SynthController`/`CursorControl` for playback with note highlight + cursor; play/stop buttons); `plantuml` → Kroki: before the first request, if `localStorage[LS.krokiConsent] !== "1"` show an inline "Send this diagram's source to kroki.io?" Allow/Cancel card (Allow sets the flag); request `POST https://kroki.io/plantuml/svg`, `Content-Type: text/plain`, body = source, 15 s timeout, 2 retries, SVG sanitized with `DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true } })`.
- All SVG results are sanitized with that DOMPurify svg profile before insertion (except `vega-embed`/`markmap`/`leaflet`/`three` which render into DOM/canvas they own).
- `diagram-shell.tsx` toolbar (`[data-md-ui]`, excluded from exports): Copy source/Copy image (PNG via canvas → `navigator.clipboard.write([new ClipboardItem({"image/png": blob})])`), Download PNG, Download SVG (SVG-based fences only), Open viewer (modal with wheel-zoom + drag-pan + reset). PNG rasterisation: SVG → `Image` → canvas with solid background (`#fff` light / `#0d1117` dark) at 2× scale.
- `prepareForExport`: `root.cloneNode(true)`; for each `.md-diagram`: SVG results inlined as-is (resolve `<foreignObject>` mermaid labels by leaving them — `html-to-image` handles them), leaflet/three/abc-canvas → `<img src=dataURL>` captured from the LIVE node before cloning (map container via `html-to-image` `toPng`; three via `renderer.domElement.toDataURL()` after a forced render with `preserveDrawingBuffer:true`); remove `[data-md-ui]`; wait for `document.fonts.ready` and `<img>` decode.
- `dialogs/diagram-insert.tsx`: searchable template list grouped Mermaid / PlantUML / D2 / Graphviz / Vega-Lite / ABC notation / WaveDrom / Markmap (≥ 3 templates per group in `_lib/diagrams/templates.ts`, each `{ id, group, title, code }`, code is inserted as ```` ```fence\ncode\n``` ````), left list, source `<textarea>` editable, right live preview using `enhancePreview` on a scratch element (debounced 300 ms; PlantUML preview obeys the same consent); cached previews in Cache API cache `diagram-previews` keyed by fence+source hash (SVG responses only). "Insert" inserts at the cursor via the EditorHandle.

#### Slice F — Cloudflare Worker backend (`workers/markdown-share/`)

Package: `package.json` (`"scripts": { "dev": "wrangler dev", "deploy": "wrangler deploy", "typecheck": "tsc --noEmit" }`), `tsconfig.json` (`types: ["@cloudflare/workers-types"]`, strict), `wrangler.toml` (`name = "markdown-share"`, `main = "src/index.ts"`, `compatibility_date = "2026-12-01"`, `[[kv_namespaces]] binding = "SHARE_KV"` with placeholder `id = "REPLACE_WITH_KV_NAMESPACE_ID"`, `[[durable_objects.bindings]] name = "LIVE_ROOMS" class_name = "LiveRoom"`, `[[migrations]] tag = "v1" new_sqlite_classes = ["LiveRoom"]`, `[vars] ALLOWED_ORIGINS = "https://REPLACE_WITH_APP_ORIGIN"`), `README.md` (deploy steps: `npm i`, `wrangler kv namespace create SHARE_KV`, paste id, set ALLOWED_ORIGINS, `wrangler deploy`, then set `NEXT_PUBLIC_MARKDOWN_SHARE_URL` for the Next app). Add `workers` to the root `eslint.config.mjs` `globalIgnores` and to root `tsconfig.json` `exclude` so the root lint/typecheck do not scan it.
- `src/index.ts` — plain `fetch` router (no framework). CORS on every response: allowed iff `Origin` ∈ `ALLOWED_ORIGINS` (comma list) or matches `^https?://(localhost|127\.0\.0\.1)(:\d+)?$` or is the literal `null`; else 403 for API calls and WebSocket upgrades. `OPTIONS` ⇒ 204 with `Access-Control-Allow-Methods: GET,POST,PUT,DELETE,OPTIONS`, `Access-Control-Allow-Headers: content-type,x-delete-token`.
- `POST /api/share` body `{ content:string, mode:"view"|"edit", title:string }` → reject non-JSON/oversize (`content.length > 8_000_000` ⇒ 413, bad shape ⇒ 400). id = 10 chars from `23456789abcdefghjkmnpqrstuvwxyz` via `crypto.getRandomValues` (retry up to 3× on KV collision); `deleteToken` = 32 random bytes base64url; KV key `share:<id>` value `{ content, mode, title, createdAt, size, deleteTokenHash: sha256hex(token) }`, `expirationTtl: 7_776_000`. Response `201 { id, deleteToken }`, header `Cache-Control: no-store`.
- `GET /api/share/:id` (id regex `^[2-9a-hj-km-np-z]{10}$`, else 404) → `{ content, mode, title, createdAt }` / 404, `no-store`. `DELETE /api/share/:id` requires `x-delete-token` whose sha256 equals `deleteTokenHash` (else 403) → 204.
- `PUT /api/media` raw body + `Content-Type`; allowed types: `image/png|jpeg|webp|gif`, `video/mp4|webm|ogg`; limits by type from `LIMITS` (image 300 KiB, gif 5 MiB, video 10 MiB; others 415/413). id = first 32 hex of SHA-256 of the bytes (content-addressed); key `media:<id>`, value bytes with KV `metadata:{ contentType }`, `expirationTtl: 7_776_000` rewritten on every upload (re-upload refreshes TTL). Response `{ url: "<origin>/api/media/<id>" }`. `GET /api/media/:id` streams bytes with stored `Content-Type`, `Cache-Control: public, max-age=86400`, `X-Content-Type-Options: nosniff`; CORS `*` for GET (embedded in exported HTML).
- Live Share — `GET /live-room/:roomId` with `Upgrade: websocket`; query: `cap` (bearer capability) and, only when creating, `create=1&hostCap=…&editCap=…&viewCap=…` (each ≥ 22 base64url chars). `roomId` regex `^[A-Za-z0-9_-]{16,32}$`. The Worker validates Origin then forwards to `env.LIVE_ROOMS.get(env.LIVE_ROOMS.idFromName(roomId))`.
- `class LiveRoom extends DurableObject` using the WebSocket Hibernation API (`ctx.acceptWebSocket(ws, [role])`, `webSocketMessage`, `webSocketClose`, `alarm`). Storage key `live-room-auth-v1` = `{ hostCap, editCap, viewCap, createdAt }`. Connect rules: if no stored auth and `create=1` ⇒ store the three caps, role=host; if stored auth: compare `cap` (constant-time) to the three → role `host|edit|view`, else close 4401; if role≠host and no host socket is attached ⇒ close 4404 "room unavailable"; if sockets ≥ 64 ⇒ close 4429. When the host socket attaches, `deleteAlarm()`. When the host socket closes, `setAlarm(now + 10_000)`; `alarm()` with no host socket ⇒ broadcast control `ended`, close all with 4410, `deleteAll()`.
- Wire format (binary frames, ArrayBuffer): byte 0 = channel (`0` markdown doc, `1` review doc, `2` awareness, `3` control), byte 1 = kind (`0` request-state, `1` update/payload; for channel 3: `1` = host ends session), rest = payload. Role filter (drop silently, no error frame): channel 0 kind 1 ⇒ host|edit only; channel 1 kind 1 ⇒ host|edit|view; request kind 0 on channels 0/1 ⇒ all; channel 2 ⇒ all; channel 3 ⇒ host only (broadcast to all others, then close all sockets with 1000 and `deleteAll()`); frames > 8 MiB ⇒ close 1009; frames < 2 bytes ⇒ ignore. Every accepted frame is relayed verbatim to every other socket. The DO never persists document content.
- Tests (Vitest is not in this repo; verification is manual via `wrangler dev`, see Verification).

#### Slice G — Media pipeline, local import, drag-drop, GitHub import (`_lib/media/*`, `_lib/import/*`, `_components/dialogs/{github-import,media-consent}.tsx`)

- `media/upload.ts` (`uploadMedia`): if `SHARE_BASE` is empty ⇒ throw `MediaError("unsupported")` with message "Media upload needs NEXT_PUBLIC_MARKDOWN_SHARE_URL". First use requires consent (`LS.mediaConsent`): dialog states "Uploaded media is stored publicly for 90 days at an unguessable HTTPS URL"; declining throws `MediaError("consent")`. Source > 25 MiB ⇒ `too-large`. Type detection by `file.type`. Still image: if `size ≤ 300 KiB` and type is png/jpeg/webp keep bytes; otherwise draw to a canvas (max edge 2048 px) and `toBlob("image/webp", q)` lowering `q` from 0.85 by 0.1 down to 0.4 and then scaling by 0.8 until ≤ 300 KiB (min edge 320 px else `too-large`). GIF kept byte-for-byte, must be ≤ 5 MiB. Video mp4/webm/ogg kept byte-for-byte, ≤ 10 MiB. `PUT {SHARE_BASE}/api/media` with `Content-Type` → `{ url }`. Concurrency 1 with a progress toast.
- `import/local.ts` (`normalizeToMarkdownFiles`): accepts `.md`, `.markdown` (case-insensitive) or `text/markdown`; rejects > 10 MB; reads the first 8 KB and rejects any `0x00` byte; rejected files surface a toast "File not supported" with format/size guidance.
- `import/drop.ts`: handles `dragover/drop` on the workspace: shows a compact "Drop Markdown files to import" notice; walks `DataTransferItem.webkitGetAsEntry()` recursively preserving nested and empty folders; returns `{ folders: string[][], files: { path: string[]; file: File }[] }`; reads with bounded concurrency 4; progress toast with item counts. Target = currently visible Explorer destination (folder/root).
- `import/github.ts`: parse `github.com/<o>/<r>`, `/tree/<ref>/<path>`, `/blob/<ref>/<path>`, `raw.githubusercontent.com/<o>/<r>/<ref>/<path>`. Ref resolution against `https://api.github.com/repos/<o>/<r>/commits/<ref>` (ref may contain `/`: try the longest path-prefix candidates in order against the API, first 200 wins) → immutable commit SHA; default branch from `GET /repos/<o>/<r>`. Direct file URL ⇒ import immediately. Repo/folder URL ⇒ `GET /repos/<o>/<r>/git/trees/<sha>?recursive=1`, filter blobs ending `.md|.markdown` under the path; if `truncated` is true show a warning toast. Public files: `https://raw.githubusercontent.com/<o>/<r>/<sha>/<path>`; private (token selected): `GET https://api.github.com/repos/<o>/<r>/contents/<path>?ref=<sha>` with `Authorization: Bearer <token>` and `Accept: application/vnd.github.raw+json`. The token is only ever sent to `api.github.com`. Requests rate-limited to 4 in flight, 100 ms spacing. Default-branch imports create a folder named `<repo>` and reproduce nested dirs; explicit ref/folder imports create `<repo>@<short-sha>`.
- `import/tokens.ts`: PAT vault (≤ 50 entries, name ≤ 60 chars) in IndexedDB `metadata["githubTokens"]`, each token AES-GCM encrypted with a non-extractable random key stored in the same record (this is obfuscation-at-rest against casual inspection, not protection from same-origin script; the UI says "Stored on this device"). Adding validates with `GET https://api.github.com/user`; failure ⇒ error toast and nothing stored. Remove individually. No passphrase prompts.
- `github-import.tsx` dialog: step 1 URL (520 px wide) + "Private repository access" panel (select token, "Add another access token" form: name + token, Add access/Cancel, remove selected token); step 2 (760 px) repo row (name left; branch/ref badge + linked 7-char SHA right; full ref in `title`), shimmer skeleton while discovering, searchable tree with folder icons (neutral closed / accent open), selected count, select-all/deselect-all, collapse/expand-all, Import button with spinner. Import writes through `workspace.createFolder/createDoc` (slice A contract) without opening tabs.

### Phase 2 — parallel slices (E, H, I). They consume Phase 1 outputs.

#### Slice E — Export (MD/HTML/PNG/PDF) and Share Snapshot (`_lib/export/*`, `_lib/share/*`, `_components/dialogs/{export-pdf,export-html,export-image,share}.tsx`)

- Filenames: `sanitizeFilename(title) || "document"` + extension. Download helper `saveBlob(blob, name)` (`URL.createObjectURL`, temporary `<a download>`, revoke).
- `exportMarkdown`: Blob `text/markdown;charset=utf-8`.
- `exportHtml`: dialog asks Light/Dark (persisted `LS.exportAppearance`, shared with PNG/PDF). Steps: `prepared = await prepareForExport(previewRoot, appearance)` (slice D); build standalone doc: `<!doctype html><html data-theme><head><meta charset><meta name="viewport"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: https:; media-src https:; style-src 'unsafe-inline' https://cdn.jsdelivr.net; font-src https://cdn.jsdelivr.net data:">`, `<title>`, `<style>` = `previewCss(visual)` (slice C, the same string the live preview uses) with the chosen appearance's variables hard-set, and — only when the document has math (`.katex` present) — `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@<katex version>/dist/katex.min.css">`; body = `<main class="md-preview">` + prepared innerHTML. YAML front matter is already in the preview as a table. No scripts. (Upstream's SRI is not reproduced: the only external resource is the KaTeX stylesheet; if SRI is wanted compute it at implementation time with `openssl dgst -sha384 -binary … | base64` and add `integrity` + `crossorigin="anonymous"`.)
- `exportPng`: `prepared` mounted in an off-screen host (`position:fixed; left:-100000px; width:880px; background:<appearance bg>`), wait fonts/images, `html-to-image` `toPng(host, { pixelRatio: 2, backgroundColor, cacheBust:true })`; height > 16 384 px ⇒ error toast "Document is too tall for a single PNG; use PDF". Progress callbacks at prepare/capture/save; `signal.aborted` ⇒ throw `AbortError`, remove host.
- `exportPdf` standard: build an `<iframe>` (hidden, same-origin `srcdoc`) containing the same standalone HTML as `exportHtml` plus print CSS (`@page { margin: 16mm }`, body font-size 10pt, `thead { display: table-header-group }`, `pre, code { white-space: pre-wrap; overflow-wrap: anywhere }`, `h1,h2,h3 { break-after: avoid }`, `tr, img, figure, .md-diagram { break-inside: avoid }`), wait for fonts/images, call `iframe.contentWindow.print()`, remove the iframe on `afterprint`. Browser header/footer suppression is not controllable (the dialog tells the user to untick "Headers and footers").
- `exportPdf` rendered: `jsPDF({ unit:"pt", format:"a4" })`; render host at 794 px wide (A4 @96 dpi); collect direct-child block boundaries (`offsetTop+offsetHeight`); page height in px = 1123 − margins (40 px top/bottom) ⇒ 1043; greedy page breaks at the largest block boundary ≤ current offset + page height; a single block taller than a page is cut every 1043 px; for each page `toCanvas` of the host clipped to the page rows (create one capture canvas at 2× scale per page, then `pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), …)` and release the canvas), `signal` checked between pages; `pdf.save(name)` only after all pages succeed (cancel ⇒ no file).
- Dialogs: each has appearance toggle (Light/Dark), PDF dialog has mode radio Standard (recommended; selectable text) vs Rendered (image pages) with the limits text from upstream, progress bar, Cancel (aborts `AbortController`). Disabled while `exportBusy`.
- Share Snapshot (`_lib/share/snapshot.ts`): `createSnapshot`: `bytes = new TextEncoder().encode(text).length`. If `bytes < LIMITS.snapshotInlineBytes` build `encoded = base64url(zlibSync(utf8))`; if `location.origin + "/tools/markdown#share=" + encoded + "&mode=" + mode + "&title=" + encodeURIComponent(title)` exceeds 8 000 chars fall through to stored. Stored: `POST {SHARE_BASE}/api/share` → URL `<origin>/tools/markdown#id=<id>` (mode/title live server-side). If stored is needed and `SHARE_BASE` is empty, throw `ShareError("unconfigured")` and the dialog shows "Large snapshots need NEXT_PUBLIC_MARKDOWN_SHARE_URL". `parseShareHash(hash)`: `#share=` ⇒ inflate with `unzlibSync`; `#id=` ⇒ `GET /api/share/<id>` (404/expired ⇒ returns null and the workspace shows the "Share error" dialog with "Try again").
- `share.tsx` dialog: mode radio "View only" (opens preview-only) / "Can edit" (opens Split, recipient edits their own copy), "Create share link" → shows URL, "Copy link", stored/inline label. Disabled with tooltip for: temporary snapshot tabs, Live Share participants (host may).

#### Slice H — Live Share (`_lib/live/*`, `_components/live-share-dialog.tsx`, `_components/presence-bar.tsx`)

- `provider.ts`: `WebSocket("<SHARE_BASE ws(s)>/live-room/<roomId>?cap=<cap>[&create=1&hostCap=…&editCap=…&viewCap=…]")`, `binaryType = "arraybuffer"`. Frames use slice F's wire format. On open: send `[0,0]` and `[1,0]` (request-state). On receiving `[ch,0]` request: if this client `synced` for that channel, reply `[ch,1]+Y.encodeStateAsUpdate(doc)`. On receiving `[ch,1]+update`: `Y.applyUpdate(doc, update, "remote")`, mark channel synced. Local doc updates with origin ≠ `"remote"` ⇒ send `[ch,1]+update` (viewer clients only send channel 1; their channel-0 edits are impossible because the editor is read-only). Awareness (`y-protocols/awareness`): `[2,1]+encodeAwarenessUpdate`; local `user = { name, color }`; heartbeat re-broadcast every 15 s; entries older than `LIMITS.livePresenceStaleMs` are removed client-side by a 5 s interval using a `lastSeen` map (the `outdatedTimeout` field of `y-protocols` Awareness is NOT relied on — unverified). Reconnect with exponential backoff (1 s→10 s) while status is `connecting`; the host keeps its docs so a reconnect within the 10 s grace period resumes silently.
- `startLive`: client generates `roomId` (16 random bytes base64url), `hostCap/editCap/viewCap` (16 random bytes base64url each), seeds `ydoc.getText("md")` with `text` and the review doc `review.getMap("threads")` from `threads`, connects with `create=1`, stores the host secret only in memory (a host reload ends the session; documented in the dialog). `inviteUrl(mode)` = `<origin>/tools/markdown#live=<roomId>.<edit|view>.<cap>` (hash ⇒ credentials never hit server logs). The invite never contains Markdown.
- `joinLive`: connect without `create`; wait up to 8 s for channel-0 state; timeout or close codes 4401/4404/4410 ⇒ status `expired` ⇒ "Live session unavailable" modal; role derived by the Worker is echoed by nothing — the client knows `edit|view` from the URL and sets the editor read-only for `view`. Participant tab is temporary (not persisted; `docId = "live:<roomId>"`), "Leave" restores the previous tab.
- Editor binding: slice B exposes `extensions` prop; pass `yCollab(ytext, awareness, { undoManager: new Y.UndoManager(ytext) })` from `y-codemirror.next` (remote cursors + selections with names) and drop the default `history()` while live (the editor keeps `history` reconfigured through a `Compartment`).
- Host persistence: while live, host observes `ytext` and calls `workspace.setText(docId, ytext.toString())`; threads from `review.getMap("threads")` are written back to `workspace.updateMeta(docId, { threads })`.
- Dialog (`live-share-dialog.tsx`): display name input (stored `localStorage md.liveName`), access radio Can edit / View only, "Start session" → shows invite links for the chosen mode, "Copy invite link", participant list (avatars initials + colour), "End live session" (sends `[3,1]`). Presence bar in the toolbar shows up to 5 avatars +N. `ended`/`expired` statuses show the modal; participants see "The host ended this session" and the tab is closed.
- Env: when `SHARE_BASE` is empty the Live Share button is disabled with tooltip "Set NEXT_PUBLIC_MARKDOWN_SHARE_URL to enable Live Share".

#### Slice I — Comments (`_lib/comments/*`, `_components/comments-panel.tsx`)

- Anchoring (`anchor.ts`): from a `Selection` inside `.md-preview`, find the enclosing top-level block element (child of the preview root; its index among rendered blocks equals the index among non-`space` `marked.lexer` tokens) and compute `blockHash` (fnv1a32 of that token's `raw`), `quote`, and `start/end` offsets in the block's `textContent`. Click on an `img`, `.md-diagram`, map, STL, ABC, or `.katex` creates a `media` anchor with `quote` descriptor. Resolution: a thread is anchored iff the block at `blockIndex` still has the same `blockHash`; otherwise it is shown as "Unanchored" in the panel (never re-attached to a different block).
- Highlights: `CSS.highlights.set("md-comment", new Highlight(...ranges))` and `md-comment-active` for the selected thread (blue, `::highlight()` styles); media anchors get `data-md-comment="<threadId>"` outline. Hover/click synchronises card ↔ highlight (card scrollIntoView; highlight scrolls into view).
- Panel (`comments-panel.tsx`): New button (enabled when a selection/anchor exists) → temporary highlight + compose box (Cancel removes it); threads list with filter Open / Resolved / All; thread card shows anchor quote, comments with nested replies (via `parentId`, rendered indented to depth 3 then flat), Reply field, Edit/Delete per comment (author's own: `author === currentName`), Resolve/Reopen. Local author = "Author"; in Live Share the author = awareness display name (renaming updates new comments only). Data: local ⇒ `workspace.updateMeta(docId, { threads })`; live ⇒ the Y review map from slice H (Y.Map id → JSON thread; thread mutations replace the whole entry). View-only live participants may comment. Layout: desktop right side panel (shares the right-dock slot with Outline; opening one closes the other), tablet drawer, mobile bottom sheet. Opening a new tab closes the panel; closing restores the previous view mode.
- Comments are excluded from Markdown/HTML/PDF/PNG/print, duplicate (`duplicate()` clears `threads`), and snapshots; included in workspace backups (slice A already serializes `threads`).

### Phase 3 — Workspace shell and integration (slice J, one agent, after Phases 1–2)

`_components/workspace.tsx` (replace Phase-0 placeholder) + `_components/{explorer,tab-bar,header-actions,status-bar,settings-menu,preview-styling-dialog,storage-backup-dialog,trash-dialog,about-dialog,reset-dialog,secret-dialogs,move-dialog,rename-dialog,quick-start,release-notes-tab}.tsx` + `_lib/hotkeys.ts`.

- Layout inside `ToolDetailHeader` (title "Markdown", icon `FileText`, description "Local-first Markdown editor with live preview"): `actions` slot holds the header buttons (each `Button variant="ghost" size="icon-sm"` + tooltip with shortcut): view mode group Edit | Split | Preview (`Mod-e` toggles Edit↔Preview), Sync-scroll toggle (`Mod-Shift-s`, only in split), New menu (New document / From files / From GitHub / Welcome template), Copy Markdown (`Mod-Shift-c`, copies whole raw document), Export menu (Markdown, HTML, PDF, Image), Share Snapshot, Live Share, Comments, About, Settings menu (appearance light/dark via `useTheme().setTheme`, Preview Styling, Private mode toggle, Storage & Backup, Trash, Reset workspace). `ToolsLayout` padding is kept; the workspace container is `h-[calc(100dvh-3.5rem-5.5rem)] min-h-[480px]` below the header (navbar is `h-14`; header ≈ 44 px + gaps — tune in the browser) with `flex` columns: Explorer | (tabs + toolbar + panes + status bar) | Outline/Comments dock.
- Explorer (`UiState.sidebarOpen` toggle `Mod-Shift-l`, resizable 220–480 px with separator keyboard support, drawer overlay < 768 px): roots Workspace and Secret Workspace (Locked badge; unlock/create-password dialogs from slice A; Reset Secret Workspace item), filter tabs All/Recent/Favs, search box (`Mod-p` quick open focuses it), natural-sorted tree, inline rename (F2 or double-click), multi-select (Ctrl/Cmd-click toggle, Shift-click range), drag docs/selections onto folders/roots (HTML5 DnD → `workspace.moveDocs`) + Move dialog for keyboard/touch, item menu: Open, Open in split, Rename, Duplicate, Favorite, Move, Download .md, Download ZIP (folder or multi-select), Delete (→ Trash; mixed selection with folders asks confirmation). Browser folder drop onto Explorer uses slice G `drop.ts`. New file/New folder buttons act on the selected location.
- Tabs: ids from `LS.openTabs` (persisted order), drag reorder, middle-click close (document stays saved), hover title = `folder/path/name.md`, menu: Rename, Duplicate, Favorite, Open beside (second document = `secondaryDocId` in component state; both panes use a shared Edit/Preview toggle and matching spacing), Download .md, Close, Close others/right/left/all; ARIA `tablist` with roving focus (ArrowLeft/Right/Home/End/Enter/Space); scroll buttons when overflowing. Temporary tabs (Release Notes, Share Snapshot viewer, Live Share) are flagged `temporary` in component state and excluded from persistence and from `openTabs`. Release Notes tab opens on first run in the background (not focused) and in the foreground after `APP_VERSION` changes; closing it writes `LS.seenReleaseNotes`; About → Show Release Notes reopens; it is read-only and shows a back-to-top button.
- Panes: toolbar (slice B) above editor; resizable divider in split (min 20% each side, ArrowLeft/Right adjusts by 2%, persisted `UiState.splitRatio`); on < 1024 px split collapses to Edit/Preview only. Empty workspace shows Quick Start (New document, Open from device, Import from GitHub, Welcome template, Open Explorer) and the same five items in its context menu.
- Status bar: "N Min Read · N Words · N Chars" centred, right side "Saving…" / "All changes saved", an "Incognito" indicator while Private mode is on.
- Fullscreen: `F11` and `Mod-Alt-f`: `document.documentElement.requestFullscreen()`; if unavailable or rejected, toggle "Expanded view" (workspace gets `fixed inset-0 z-50 bg-background`, navbar hidden by z-index) with an info toast; Escape exits (dialogs consume Escape first).
- Hash routing on mount and `hashchange`: `#share=…`/`#id=…` ⇒ `parseShareHash` ⇒ temporary read-only (view) or editable (edit) tab, not persisted, cannot be re-shared; `#live=<room>.<role>.<cap>` ⇒ name prompt ⇒ `joinLive`. After handling, `history.replaceState(null, "", location.pathname)`.
- Dialogs shared across slices mount once here: toast provider, link/image/table/reference/alert/symbols/emoji/diagram-insert, find panel + diff, GitHub import, export dialogs, share, live share, expired-live and share-error dialogs, rename, clear-document (confirm), reset-workspace (confirm, destructive), storage & backup (usage bar from `storageUsage`, normal vs secret counts, "Backup" with "Include Secret Workspace" checkbox → Download Backup, Import Backup with replace-confirmation), Trash (search, multi-select, Restore, Delete permanently, Empty Trash — all destructive ones confirm), Preview Styling (selects for the 5 `VisualSettings`, Reset defaults, Done; persists `LS.visual`; each Mermaid option has an "About" tooltip), About (version `APP_VERSION`, link to `https://github.com/rakha-elctrnx/sekadar-tools`, Show Release Notes). Header links: "View on GitHub" and "Report an issue" (`…/issues/new`) live in About.
- Hotkeys: one `keydown` listener in `_lib/hotkeys.ts` mapping the workspace-level table (Mod-e, Mod-Shift-l, Mod-,, Mod-Shift-s, Mod-Shift-c, Mod-p, Mod-o, Mod-s ⇒ export Markdown, Mod-n/Mod-t ⇒ new document (only when not intercepted by the browser — register but also expose `Alt-Shift-t` new tab and `Alt-Shift-w` close tab), Ctrl-Tab/Ctrl-Shift-Tab next/prev document, F11, Escape) calling `preventDefault` only when handled.
- Read-only rules: view-only snapshot tabs, view-only live tabs, and Release Notes disable all mutating toolbar items and announce via an `aria-live="polite"` region "This document is read-only".
- Accessibility: dialogs from shadcn/base-ui already trap focus and close on Escape; toasts use `role="status"`; status changes (imports, live share, read-only) announced via the live region; honour `prefers-reduced-motion`.
- Remove Phase-0 stubs: no `throw new Error("not implemented")` may remain (`grep -rn "not implemented" src/app/tools/markdown` returns nothing).

## Critical files & anchors

- `src/lib/tools.ts` — the single registry entry (`href: "/tools/markdown-previewer"`) drives navbar, mega menu, home grid; update once (Phase 0).
- `public/sw.js` — `CACHE_NAME` + `PRECACHE_ASSETS` contain the old route; bump to `sekadartools-v3` (Phase 0).
- `src/app/layout.tsx` — footer claims "No data is sent to any server"; made inaccurate by this feature (Phase 0).
- `src/components/tool-detail-header.tsx` / `src/components/ui/button.tsx` — reuse for header chrome (`Button` sizes `xs`, `icon-sm`; accent `#c5030c`).
- `src/components/theme-provider.tsx` — `useTheme().resolvedTheme` drives CodeMirror, Mermaid, diagram and export themes; do not add a second theme mechanism.
- `node_modules/next/dist/docs/app/guides/lazy-loading.md` and `…/api-reference/turbopack.md` — `ssr:false` placement rule and `new Worker(new URL(...))` support (AGENTS.md/CLAUDE.md require reading Next docs before writing Next code).

## Verification

Prerequisites: `npm install` done; two terminals. Worker: `cd workers/markdown-share && npm install && npx wrangler dev --local` (KV/DO are simulated locally; default port 8787). App: root `.env.local` with `NEXT_PUBLIC_MARKDOWN_SHARE_URL=http://localhost:8787`, then `npm run dev`.

Static gates (run at the end of every phase): `npm run lint`; `npx tsc --noEmit`; `(cd workers/markdown-share && npx tsc --noEmit)`; `npm run build` (must succeed — confirms Turbopack bundles the worker, mermaid, three, d2 wasm; if the d2 wasm fails to bundle, apply the Slice D fallback and rebuild).

Rename (Phase 0): `grep -rIn -i "markdown-previewer\|markdown previewer\|MarkdownPreviewer" src public` ⇒ empty; open `http://localhost:3000/tools/markdown` ⇒ page renders; `http://localhost:3000/tools/markdown-previewer` ⇒ 404; home page card reads "Markdown" linking to `/tools/markdown`; DevTools → Application → Service Workers shows cache `sekadartools-v3` only.

Behavior checks (browser via the `browser` tool or manually; each is input ⇒ expected observable):
1. Typing `# Hello` ⇒ preview shows `<h1 id="hello">`; status bar shows `1 Words`/`7 Chars`/`1 Min Read`; after ~0.5 s shows "All changes saved"; reload ⇒ text persists.
2. Paste the Welcome doc ⇒ KaTeX equation, hljs-highlighted `js` block, Mermaid flowchart + sequence diagram, GFM table/task list, 5 alert types, footnote with back-ref, `==mark==`, `x^2^`, `H~2~O`, definition list, front-matter table all render; a `<script>alert(1)</script>` and `<img src=x onerror=alert(1)>` in the doc produce no alert and no `onerror` attribute in the DOM.
3. Each fence (`graphviz`, `d2`, `vega-lite`, `wavedrom`, `markmap`, `geojson`, `topojson`, `stl`, `abc`) renders non-empty content; `plantuml` first shows the consent card, Allow ⇒ SVG (needs internet); an invalid `mermaid` block shows an inline error without breaking other blocks; STL > 2 MiB shows an inline size error.
4. Find/replace: `Mod-f`, query `foo` with Regex on and replacement `$1` works per regex semantics; scope "heading" only hits headings; a replacement removing one `$$` is rejected with the math/Mermaid message; Replace All shows a diff preview and Commit applies it; `Mod-z` undoes it in one step.
5. Slash menu: typing `/` at column 0 opens it; `/head` filters; Enter inserts; `a/b` and `http://x` do not open it.
6. Explorer: create folder + 3 docs `Untitled 2`, `Untitled 10`, `Untitled 1` ⇒ order 1, 2, 10; drag a doc into the folder; delete the folder ⇒ docs move to root; delete a doc ⇒ appears in Trash; Restore ⇒ back; Private mode on ⇒ edits are lost after reload, off ⇒ normal.
7. Secret Workspace: create password, add doc, reload ⇒ "Locked"; wrong password ⇒ rejected; correct ⇒ doc visible; in DevTools IndexedDB `secretRecords` contains no plaintext title/text.
8. Backup: export ZIP, Reset workspace, Import Backup ⇒ docs, folders, favorites, comments restored; ZIP contains `.md` files under folder paths.
9. Import: drop a `.md` file, a folder with nested subfolders, and a binary renamed `x.md` (null bytes) ⇒ first two import, third rejected with "File not supported"; a file > 10 MB rejected; GitHub import of `https://github.com/ThisIs-Developer/Markdown-Viewer` lists Markdown files in a searchable tree and imports a selection under a `Markdown-Viewer` folder.
10. Export: Markdown downloads raw text; HTML opens standalone offline (apart from KaTeX CSS) with diagrams as inline SVG and the chosen appearance; PNG downloads and shows diagrams; PDF Standard opens the print dialog with only the document (no app chrome); PDF Rendered downloads multi-page A4 and Cancel mid-way produces no file.
11. Share Snapshot: short doc ⇒ URL `#share=…&mode=view` ⇒ open in a new tab ⇒ read-only preview, not saved to Explorer; doc ≥ 3 000 bytes ⇒ `#id=…` (Worker `GET /api/share/<id>` returns content; KV TTL 7 776 000 s) ⇒ opens; with the Worker stopped ⇒ "Share error" dialog with Try again.
12. Media: paste an image into the editor ⇒ consent dialog on first use ⇒ upload toast ⇒ `![](http://localhost:8787/api/media/<id>)` inserted and renders; a 400 KB PNG is converted to WebP ≤ 300 KiB; a 6 MB GIF is rejected with a too-large toast.
13. Live Share (two browser profiles): host starts session (Can edit) ⇒ guest opens the invite hash ⇒ guest sees the document, both see each other's named cursors and avatars; guest edit appears for host; invite as View only ⇒ guest editor read-only but can add a comment that the host sees; host "End live session" ⇒ guest sees "host ended" modal; stop the Worker ⇒ guest join shows the expired-room modal within ~8 s; a 65th connection is refused (close 4429) — verify with a small `ws` script against `wrangler dev`.
14. Comments: select a paragraph ⇒ New ⇒ comment + reply ⇒ highlight and card sync; edit the paragraph text ⇒ thread shows "Unanchored"; Resolve moves it under Resolved; comments absent from HTML export and snapshot.
15. Outline/TOC: headings tree collapses/expands, click scrolls in Editor/Preview/Split without changing mode; Copy TOC with defaults on a doc with H1–H4 emits H2–H4 bullet links matching preview anchors (duplicate headings get `-1`).
16. UI chrome: `Mod-e` toggles Edit/Preview; `Mod-Shift-l` toggles Explorer; `F11` enters fullscreen/expanded view and Escape exits; RTL toggle flips editor and preview; light/dark switch re-themes editor, Mermaid and exports; layout usable at 390 px width (drawer Explorer, no split).
17. Rich copy: select a table in the preview, copy, paste into a rich-text editor (e.g. Google Docs) ⇒ table keeps structure; `Mod-Shift-c` copies raw Markdown.

Per-slice isolated checks while building (seconds each): A — a throwaway page-less script is NOT used; test through the browser console against `workspace` after wiring; F — `curl -i -X POST localhost:8787/api/share -H 'content-type: application/json' -d '{"content":"x","mode":"view","title":"t"}'` ⇒ `201` with `id` (10 chars) and `deleteToken`; `curl localhost:8787/api/share/<id>` ⇒ content; `DELETE` without `x-delete-token` ⇒ 403, with it ⇒ 204 then GET ⇒ 404; `PUT /api/media` with a 400 KB PNG ⇒ 413, with a 100 KB PNG ⇒ `{url}` and GET returns identical bytes.

## Assumptions & contingencies

- Assumption (user-overridable): the old URL `/tools/markdown-previewer` is removed with no redirect (clean cutover). If bookmarks matter, add one permanent redirect in `next.config.ts` `redirects()` — not planned.
- Assumption: Worker is deployed by the user (Cloudflare account, KV namespace id, `ALLOWED_ORIGINS`); the app works fully without it except Share (large), media upload and Live Share, which show an explicit "set NEXT_PUBLIC_MARKDOWN_SHARE_URL" state.
- Assumption: Math uses KaTeX (not upstream's MathJax) — smaller and offline; `mathFont` therefore offers `computer-modern` and `serif` only. Contingency: if `serif` visibly breaks KaTeX glyph layout, drop `mathFont` from `VisualSettings` and the Preview Styling dialog rather than shipping a broken option.
- Assumption: Emoji use bundled `gemoji` unicode data, no GitHub network call.
- Assumption: Share Snapshot hash form is `#share=<b64url zlib>&mode=…&title=…` / `#id=<id>`; Live invite is `#live=<room>.<edit|view>.<cap>`. These are this app's own formats (not upstream-compatible).
- Contingency: if a `marked-*` extension does not support marked 18 ⇒ local extension (see dependencies). If `y-codemirror.next` conflicts with the installed `@codemirror/*` versions ⇒ align all `@codemirror/*` to the versions `y-codemirror.next` peers on. If `gemoji` field names differ from `emoji/names/tags/category` ⇒ adapt `emoji/catalog.ts` to the installed shape. If `CSS.highlights` is absent (older Safari/Firefox) ⇒ find/comment highlights in the preview are simply not drawn (editor-side find highlighting still works); no polyfill.
- Delegation: Phase 0 inline by one agent; Phase 1 fan out slices A, B, C, D, F, G in ONE parallel `task` batch (each told the contracts section verbatim and its owned paths; no slice edits another slice's files); Phase 2 fan out E, H, I; Phase 3 one agent for J + final integration and the full Verification pass. Gates (`lint`, `tsc`, `build`) run by the parent once per phase join, not by children mid-flight.
