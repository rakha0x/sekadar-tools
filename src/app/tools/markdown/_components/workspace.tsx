"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import {
  ArrowLeftRight,
  Columns2,
  Download,
  Eye,
  FileText,
  ListTree,
  Maximize2,
  MessageSquare,
  MessageSquarePlus,
  Minimize2,
  PanelLeft,
  Pencil,
  Plus,
  Settings,
  Share2,
} from "lucide-react";
import { ToolDetailHeader } from "@/components/tool-detail-header";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { ToastProvider, toast } from "@/components/ui/toast";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useTheme } from "@/components/theme-provider";
import { APP_VERSION, LS } from "../_lib/constants";
import {
  DEFAULT_UI_STATE,
  DEFAULT_VISUAL_SETTINGS,
  type DocMeta,
  type ReviewThread,
  type Root,
  type UiState,
  type ViewMode,
  type VisualSettings,
} from "../_lib/types";
import {
  naturalCompare,
  workspace,
} from "../_lib/storage/workspace-store";
import { StorageUnavailableError } from "../_lib/storage/db";
import { renderMarkdown, type HeadingInfo } from "../_lib/render/render";
import { RENDER_DEBOUNCE_MS } from "../_lib/constants";
import { useWorkspaceHotkeys } from "../_lib/hotkeys";
import { Editor, type EditorHandle } from "./editor";
import { EditorToolbar } from "./toolbar";
import { FindPanel } from "./find-panel";
import { Preview } from "./preview";
import { previewCss } from "./preview-styles";
import { OutlinePanel } from "./outline-panel";
import { Explorer, type ExplorerSelection } from "./explorer";
import { TabBar, type TabInfo } from "./tab-bar";
import { StatusBar } from "./status-bar";
import { QuickStart } from "./quick-start";
import { LinkDialog } from "./dialogs/link";
import { ImageDialog } from "./dialogs/image";
import { TableDialog } from "./dialogs/table";
import { ReferenceDialog } from "./dialogs/reference";
import { AlertDialog } from "./dialogs/alert";
import { SymbolsDialog } from "./dialogs/symbols";
import { EmojiDialog } from "./dialogs/emoji";
import { DiagramInsertDialog } from "./dialogs/diagram-insert";
import { GithubImportDialog } from "./dialogs/github-import";
import { MediaConsentHost } from "./dialogs/media-consent";
import { ExportHtmlDialog } from "./dialogs/export-html";
import { ExportImageDialog } from "./dialogs/export-image";
import { ExportPdfDialog } from "./dialogs/export-pdf";
import { ShareDialog } from "./dialogs/share";
import { StorageBackupDialog, TrashDialog } from "./dialogs/storage";
import { PreviewStylingDialog } from "./dialogs/preview-styling";
import { AboutDialog } from "./dialogs/about";
import { ConfirmDialog, MoveDialog, NewItemDialog, RenameDialog } from "./dialogs/manage";
import { SecretUnlockDialog } from "./dialogs/secret";
import { CommentsPanel } from "./comments-panel";
import dynamic from "next/dynamic";

const LiveShareDialogLazy = dynamic(
  () => import("./live-share-dialog").then((m) => m.LiveShareDialog),
  { ssr: false }
);
const PresenceBarLazy = dynamic(
  () => import("./presence-bar").then((m) => m.PresenceBar),
  { ssr: false }
);
import {
  anchorFromSelection,
  type AnchoredSelection,
} from "../_lib/comments/anchor";
import { paintCommentHighlights } from "../_lib/comments/highlights";
import { exportMarkdown } from "../_lib/export/export";
import { saveBlob } from "../_lib/export/filenames";
import { normalizeToMarkdownFiles } from "../_lib/import/local";
import { collectDroppedFiles, dropResultToMarkdownFiles } from "../_lib/import/drop";
import type { LiveSession } from "../_lib/live/session";
import { parseShareHash } from "../_lib/share/snapshot";
import { releaseNotesMarkdown } from "../_content/release-notes";
import { welcomeMarkdown } from "../_content/welcome";

function loadUiState(): UiState {
  try {
    const raw = localStorage.getItem(LS.ui);
    if (raw) return { ...DEFAULT_UI_STATE, ...(JSON.parse(raw) as Partial<UiState>) };
  } catch {
    /* ignore */
  }
  return { ...DEFAULT_UI_STATE };
}

function loadVisual(): VisualSettings {
  try {
    const raw = localStorage.getItem(LS.visual);
    if (raw) return { ...DEFAULT_VISUAL_SETTINGS, ...(JSON.parse(raw) as Partial<VisualSettings>) };
  } catch {
    /* ignore */
  }
  return { ...DEFAULT_VISUAL_SETTINGS };
}

function readIds(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

interface TempTab {
  id: string;
  title: string;
  text: string;
  mode: "view" | "edit";
  kind: "snapshot" | "live" | "release";
}

function parseHash(): { share?: string; id?: string; live?: string } {
  const hash = window.location.hash;
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  return {
    share: params.get("share") ?? undefined,
    id: params.get("id") ?? undefined,
    live: params.get("live") ?? undefined,
  };
}

export function Workspace() {
  const { resolvedTheme, setTheme } = useTheme();
  const theme = resolvedTheme;
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [ui, setUi] = useState<UiState>(() =>
    typeof window === "undefined" ? { ...DEFAULT_UI_STATE } : loadUiState()
  );
  const [visual, setVisual] = useState<VisualSettings>(() =>
    typeof window === "undefined" ? { ...DEFAULT_VISUAL_SETTINGS } : loadVisual()
  );
  const snapshot = useSyncExternalStore(workspace.subscribe, workspace.getSnapshot);
  const [tabIds, setTabIds] = useState<string[]>(() => (typeof window === "undefined" ? [] : readIds(LS.openTabs)));
  const [activeId, setActiveId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      return localStorage.getItem(LS.activeTab);
    } catch {
      return null;
    }
  });
  const [secondaryId, setSecondaryId] = useState<string | null>(null);
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [temps, setTemps] = useState<Record<string, TempTab>>({});
  const [viewModes, setViewModes] = useState<Record<string, ViewMode>>({});
  const [htmlByDoc, setHtmlByDoc] = useState<Record<string, { html: string; headings: HeadingInfo[]; hasMath: boolean }>>({});
  const [findDocked, setFindDocked] = useState(true);
  const [cursorLine, setCursorLine] = useState(1);
  const [exportHtmlOpen, setExportHtmlOpen] = useState(false);
  const [exportImageOpen, setExportImageOpen] = useState(false);
  const [exportPdfOpen, setExportPdfOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [liveOpen, setLiveOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [stylingOpen, setStylingOpen] = useState(false);
  const [storageOpen, setStorageOpen] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [githubOpen, setGithubOpen] = useState(false);
  const [diagramOpen, setDiagramOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [renameState, setRenameState] = useState<{ kind: "doc" | "folder"; id: string; name: string } | null>(null);
  const [newDocState, setNewDocState] = useState<{ folderId: string | null; root: Root } | null>(null);
  const [newFolderState, setNewFolderState] = useState<{ parentId: string | null; root: Root } | null>(null);
  const [moveState, setMoveState] = useState<{ ids: string[] } | null>(null);
  const [confirmState, setConfirmState] = useState<{ title: string; description?: string; action: string; destructive?: boolean; run(): void } | null>(null);
  const [secretMode, setSecretMode] = useState<"unlock" | "create" | null>(null);
  const [liveSession, setLiveSession] = useState<LiveSession | null>(null);
  const [liveName, setLiveName] = useState(() => {
    try {
      return localStorage.getItem("md.liveName") ?? "";
    } catch {
      return "";
    }
  });
  const [commentAnchor, setCommentAnchor] = useState<{ selection: AnchoredSelection | null; nonce: number } | null>(null);
  const [activeCommentId] = useState<string | null>(null);
  const [rightDock, setRightDock] = useState<"outline" | "comments" | null>(null);
  const [search, setSearch] = useState("");
  const [explorerSel, setExplorerSel] = useState<ExplorerSelection>({ docIds: [], folderId: null, root: "workspace" });
  const [expandedView, setExpandedView] = useState(false);
  const [shareErrorOpen, setShareErrorOpen] = useState(false);
  const [liveExpiredOpen, setLiveExpiredOpen] = useState(false);
  const [liveEndedOpen, setLiveEndedOpen] = useState(false);
  const [importBusy, setImportBusy] = useState(false);

  const editorRef = useRef<EditorHandle | null>(null);
  const [findView, setFindView] = useState<EditorView | null>(null);
  const editorRefCallback = useCallback((handle: EditorHandle | null) => {
    editorRef.current = handle;
    setFindView(handle?.view ?? null);
  }, []);
  const previewRootRef = useRef<HTMLElement | null>(null);
  const previewScrollRef = useRef<HTMLDivElement | null>(null);
  const setPreviewScrollRef = useCallback((el: HTMLDivElement | null) => {
    previewScrollRef.current = el;
  }, []);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const syncingRef = useRef(false);
  const liveTextRef = useRef(false);

  // Init workspace once.
  useEffect(() => {
    let cancelled = false;
    void workspace
      .init()
      .then(async () => {
        if (cancelled) return;
        setReady(true);
        setStorageError(false);
        const snap = workspace.getSnapshot();
        const ids = Object.keys(snap.docs);
        if (ids.length > 0 && tabIds.length === 0) {
          const first = ids.sort((a, b) => naturalCompare(snap.docs[a].title, snap.docs[b].title))[0];
          setTabIds([first]);
          setActiveId(first);
        }
        // Hash routing.
        if (window.location.hash) {
          const h = parseHash();
          if (h.share || h.id) {
            const result = await parseShareHash(window.location.hash);
            if (result) {
              const tempId = `snapshot:${Date.now()}`;
              setTemps((prev) => ({ ...prev, [tempId]: { id: tempId, title: result.title || "Shared document", text: result.text, mode: result.mode, kind: "snapshot" } }));
              setTabIds((prev) => [...prev, tempId]);
              setActiveId(tempId);
            } else {
              setShareErrorOpen(true);
            }
            window.history.replaceState(null, "", window.location.pathname);
          } else if (h.live) {
            const [roomId, role, cap] = h.live.split(".");
            window.history.replaceState(null, "", window.location.pathname);
            if (roomId && (role === "edit" || role === "view") && cap) {
              const name = window.prompt("Enter your display name for Live Share") ?? "";
              if (name.trim()) {
                try {
                  const live = await import("../_lib/live/session");
                  const session = await live.joinLive({ roomId, cap, name: name.trim() });
                  setLiveSession(session);
                } catch (error) {
                  const live = await import("../_lib/live/session");
                  if (error instanceof live.LiveError) setLiveExpiredOpen(true);
                }
              }
            }
          }
        }
        // Release notes background tab.
        try {
          const seen = localStorage.getItem(LS.seenReleaseNotes);
          if (!seen) {
            const tempId = "release:notes";
            setTemps((prev) => ({
              ...prev,
              [tempId]: { id: tempId, title: "Release Notes", text: releaseNotesMarkdown, mode: "view", kind: "release" },
            }));
            setTabIds((prev) => (prev.includes(tempId) ? prev : [...prev, tempId]));
          }
        } catch {
          /* ignore */
        }
      })
      .catch((error) => {
        if (error instanceof StorageUnavailableError) {
          setStorageError(true);
          setReady(true);
          workspace.setPrivateMode(true);
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist tabs + UI state.
  useEffect(() => {
    try {
      localStorage.setItem(LS.ui, JSON.stringify(ui));
    } catch {
      /* ignore */
    }
  }, [ui]);
  useEffect(() => {
    try {
      localStorage.setItem(LS.openTabs, JSON.stringify(tabIds.filter((id) => !id.startsWith("snapshot:") && !id.startsWith("live:") && !id.startsWith("release:"))));
      if (activeId) localStorage.setItem(LS.activeTab, activeId);
    } catch {
      /* ignore */
    }
  }, [tabIds, activeId]);

  const activeDoc: DocMeta | null = activeId ? (snapshot.docs[activeId] ?? null) : null;
  const activeTemp: TempTab | null = activeId ? (temps[activeId] ?? null) : null;
  const activeText = activeId ? (activeTemp?.text ?? texts[activeId] ?? "") : "";
  const activeReadOnly = Boolean(activeTemp) && activeTemp?.mode === "view";
  const activeThreads: ReviewThread[] = useMemo(() => activeDoc?.threads ?? [], [activeDoc?.threads]);

  // Load text for open tabs.
  useEffect(() => {
    if (!ready) return;
    for (const id of tabIds) {
      if (temps[id] || texts[id] !== undefined) continue;
      if (!snapshot.docs[id]) continue;
      void workspace.getText(id).then((text) => {
        setTexts((prev) => (prev[id] === undefined ? { ...prev, [id]: text } : prev));
      });
    }
  }, [ready, tabIds, snapshot.docs, temps, texts]);

  // Render active doc (debounced).
  useEffect(() => {
    const text = activeText;
    const chars = text.length;
    const delay = chars > 250000 ? RENDER_DEBOUNCE_MS.huge : chars > 50000 ? RENDER_DEBOUNCE_MS.large : RENDER_DEBOUNCE_MS.normal;
    const timer = window.setTimeout(() => {
      void renderMarkdown(text, visual).then((result) => {
        if (!activeId) return;
        setHtmlByDoc((prev) => ({ ...prev, [activeId]: result }));
      });
    }, delay);
    return () => window.clearTimeout(timer);
  }, [activeText, visual, activeId]);

  const previewCssText = useMemo(() => previewCss(visual), [visual]);
  const rendered = activeId ? (htmlByDoc[activeId] ?? { html: "", headings: [], hasMath: false }) : { html: "", headings: [], hasMath: false };

  // Sync scroll editor -> preview.
  const onEditorScroll = useCallback(
    (ratio: number) => {
      if (!ui.scrollSync || syncingRef.current) return;
      syncingRef.current = true;
      const scroller = previewScrollRef.current;
      if (scroller) {
        const max = scroller.scrollHeight - scroller.clientHeight;
        scroller.scrollTop = ratio * Math.max(0, max);
      }
      window.setTimeout(() => {
        syncingRef.current = false;
      }, 30);
    },
    [ui.scrollSync]
  );

  const onPreviewScroll = useCallback(
    (ratio: number) => {
      if (!ui.scrollSync || syncingRef.current) return;
      syncingRef.current = true;
      editorRef.current?.scrollTo(ratio);
      window.setTimeout(() => {
        syncingRef.current = false;
      }, 30);
    },
    [ui.scrollSync]
  );

  const jumpToLine = useCallback(
    (line: number) => {
      const view = editorRef.current?.view;
      if (!view) {
        // Preview-only: scroll heading into view.
        const root = previewRootRef.current;
        const el = root?.querySelector(`[data-line="${line}"]`) ?? root?.children[line - 1] ?? null;
        el?.scrollIntoView({ block: "start" });
        return;
      }
      try {
        const pos = view.state.doc.line(line).from;
        view.dispatch({ selection: { anchor: pos }, effects: EditorView.scrollIntoView(pos, { y: "start" }), scrollIntoView: true });
        view.focus();
      } catch {
        /* invalid line */
      }
    },
    []
  );

  const openDoc = useCallback(
    (id: string, beside = false) => {
      if (beside) {
        setSecondaryId(id);
        return;
      }
      setTabIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      setActiveId(id);
      workspace.updateMeta(id, { lastOpenedAt: Date.now() });
    },
    []
  );

  const createDoc = useCallback(
    async (o?: { folderId?: string | null; root?: Root; text?: string; title?: string }) => {
      const id = await workspace.createDoc({
        folderId: o?.folderId ?? explorerSel.folderId ?? null,
        root: o?.root ?? explorerSel.root,
        text: o?.text ?? "",
        title: o?.title,
      });
      const text = o?.text ?? "";
      setTexts((prev) => ({ ...prev, [id]: text }));
      setTabIds((prev) => [...prev, id]);
      setActiveId(id);
    },
    [explorerSel]
  );

  const closeTab = useCallback(
    (id: string) => {
      setTabIds((prev) => {
        const next = prev.filter((t) => t !== id);
        if (activeId === id) setActiveId(next[next.length - 1] ?? null);
        return next;
      });
      if (secondaryId === id) setSecondaryId(null);
      setTemps((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
    },
    [activeId, secondaryId]
  );

  const copyMarkdown = useCallback(() => {
    const text = activeText;
    if (!text) return;
    void navigator.clipboard.writeText(text).then(
      () => toast({ title: "Markdown copied", variant: "success" }),
      () => toast({ title: "Could not copy", variant: "error" })
    );
  }, [activeText]);

  const toggleEditPreview = useCallback(() => {
    if (!activeId) return;
    setViewModes((prev) => {
      const current: ViewMode = prev[activeId] ?? activeDoc?.viewMode ?? "split";
      const next: ViewMode = current === "edit" ? "preview" : current === "preview" ? "edit" : "preview";
      if (activeDoc) workspace.updateMeta(activeId, { viewMode: next });
      return { ...prev, [activeId]: next };
    });
  }, [activeId, activeDoc]);

  const focusSearch = useCallback(() => {
    document.querySelector<HTMLInputElement>('[aria-label="Search documents"]')?.focus();
  }, []);

  const openFilePicker = useCallback(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".md,.markdown,text/markdown";
    input.multiple = true;
    input.onchange = () => {
      const files = input.files ? [...input.files] : [];
      if (files.length === 0) return;
      void (async () => {
        try {
          const normalized = await normalizeToMarkdownFiles(files);
          for (const file of normalized) {
            await workspace.createDoc({ title: file.path.split("/").pop() ?? "Untitled", text: file.text, root: explorerSel.root, folderId: explorerSel.folderId });
          }
          toast({ title: `Imported ${normalized.length} file(s)`, variant: "success" });
        } catch (error) {
          toast({ title: "File not supported", description: error instanceof Error ? error.message : undefined, variant: "error" });
        }
      })();
    };
    input.click();
  }, [explorerSel]);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      if (!e.dataTransfer?.items?.length) return;
      e.preventDefault();
      setImportBusy(true);
      void collectDroppedFiles(e.dataTransfer.items)
        .then((result) => dropResultToMarkdownFiles(result))
        .then(async ({ files, skipped }) => {
          for (const file of files) {
            await workspace.createDoc({ title: file.path.split("/").pop() ?? "Untitled", text: file.text, root: explorerSel.root, folderId: explorerSel.folderId });
          }
          toast({ title: `Imported ${files.length} file(s)${skipped.length > 0 ? `, skipped ${skipped.length}` : ""}`, variant: "success" });
        })
        .catch((error) => {
          toast({ title: "Import failed", description: error instanceof Error ? error.message : undefined, variant: "error" });
        })
        .finally(() => setImportBusy(false));
    },
    [explorerSel]
  );

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      setExpandedView((v) => {
        if (!v) toast({ title: "Expanded view on" });
        return !v;
      });
    }
  }, []);

  useWorkspaceHotkeys({
    onToggleEditPreview: toggleEditPreview,
    onToggleSidebar: () => setUi((p) => ({ ...p, sidebarOpen: !p.sidebarOpen })),
    onToggleSyncScroll: () => setUi((p) => ({ ...p, scrollSync: !p.scrollSync })),
    onCopyMarkdown: copyMarkdown,
    onFocusSearch: focusSearch,
    onOpenFile: openFilePicker,
    onExportMarkdown: () => {
      if (activeId) exportMarkdown(activeDoc?.title ?? activeTemp?.title ?? "document", activeText);
    },
    onNewDocument: () => void createDoc(),
    onCloseTab: () => {
      if (activeId) closeTab(activeId);
    },
    onNextDoc: () => {
      if (!activeId) return;
      const idx = tabIds.indexOf(activeId);
      const next = tabIds[(idx + 1) % tabIds.length];
      if (next) setActiveId(next);
    },
    onPrevDoc: () => {
      if (!activeId) return;
      const idx = tabIds.indexOf(activeId);
      const next = tabIds[(idx - 1 + tabIds.length) % tabIds.length];
      if (next) setActiveId(next);
    },
    onToggleFullscreen: () => void toggleFullscreen(),
    onCloseTopmost: () => false,
  });

  // Live session text sync (host writes back to workspace).
  useEffect(() => {
    if (!liveSession || liveSession.role !== "host" || !activeId || !activeDoc) return;
    const unsub = liveSession.ydoc.getText("md").observe(() => {
      if (liveTextRef.current) return;
      const text = liveSession.ytext.toString();
      setTexts((prev) => ({ ...prev, [activeId]: text }));
      workspace.setText(activeId, text);
    });
    void unsub;
  }, [liveSession, activeId, activeDoc]);

  // y-codemirror.next + yjs are heavy and only needed during Live Share.
  // Load them on demand so the initial bundle stays light.
  const [liveExtensions, setLiveExtensions] = useState<Extension[] | null>(null);
  const liveKey = liveSession ? liveSession.roomId : null;
  useEffect(() => {
    if (!liveSession || !liveKey) return;
    let cancelled = false;
    void Promise.all([import("y-codemirror.next"), import("yjs")]).then(
      ([collab, yjs]) => {
        if (cancelled) return;
        setLiveExtensions([
          collab.yCollab(liveSession.ytext, liveSession.awareness, {
            undoManager: new yjs.UndoManager(liveSession.ytext),
          }),
        ]);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [liveSession, liveKey]);
  const activeLiveExtensions: Extension[] = liveSession ? (liveExtensions ?? []) : [];

  const tabs: TabInfo[] = tabIds.map((id) => {
    const temp = temps[id];
    if (temp) return { id, doc: null, title: temp.title, temporary: true, readOnly: temp.mode === "view" };
    const doc = snapshot.docs[id] ?? null;
    return { id, doc, title: doc?.title ?? id, temporary: false, readOnly: false };
  });

  const viewMode: ViewMode = (activeId ? viewModes[activeId] : undefined) ?? activeDoc?.viewMode ?? "split";
  const [wide, setWide] = useState(() =>
    typeof window === "undefined" ? true : window.matchMedia("(min-width: 1024px)").matches
  );
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const setViewMode = useCallback(
    (next: ViewMode) => {
      if (!activeId) return;
      setViewModes((prev) => ({ ...prev, [activeId]: next }));
      if (activeDoc) workspace.updateMeta(activeId, { viewMode: next });
    },
    [activeId, activeDoc]
  );

  const openThreadsCount = useMemo(
    () => activeThreads.filter((t) => !t.resolved).length,
    [activeThreads]
  );

  const destinations = useMemo(() => {
    const list: { id: string | null; root: Root; label: string }[] = [
      { id: null, root: "workspace", label: "Workspace" },
      { id: null, root: "secret", label: "Secret Workspace" },
    ];
    for (const folder of Object.values(snapshot.folders)) {
      list.push({ id: folder.id, root: folder.root, label: `${folder.root === "secret" ? "Secret / " : ""}${folder.name}` });
    }
    return list;
  }, [snapshot.folders]);

  const startComment = useCallback(() => {
    const root = previewRootRef.current;
    if (!root) return;
    const selection = anchorFromSelection(root, activeText);
    setCommentAnchor({ selection, nonce: Date.now() });
    if (selection) {
      setRightDock("comments");
    } else {
      toast({ title: "Select text or a diagram to comment", variant: "error" });
    }
  }, [activeText]);

  // Paint comment highlights over the live preview.
  useEffect(() => {
    const root = previewRootRef.current;
    if (!root || rightDock !== "comments") return;
    return paintCommentHighlights(root, activeThreads, activeCommentId);
  }, [rightDock, activeThreads, activeCommentId, activeText]);

  const updateThreads = useCallback(
    (next: ReviewThread[]) => {
      if (activeDoc && activeId) workspace.updateMeta(activeId, { threads: next });
      if (liveSession) {
        const map = liveSession.review.getMap<string>("threads");
        liveSession.review.transact(() => {
          for (const key of [...map.keys()]) map.delete(key);
          for (const thread of next) map.set(thread.id, JSON.stringify(thread));
        });
      }
    },
    [activeDoc, activeId, liveSession]
  );

  if (!ready) {
    return (
      <div
        className="flex flex-col gap-3"
        aria-busy="true"
        aria-label="Loading Markdown editor"
      >
        <div className="h-[58px] animate-pulse rounded-xl border border-border/70 bg-card" />
        <div className="flex h-[calc(100dvh-10.25rem)] min-h-[540px] overflow-hidden rounded-xl border border-border/70 bg-background shadow-sm">
          <div className="hidden w-[252px] shrink-0 flex-col gap-3 border-r border-border/60 bg-muted/20 p-3 lg:flex">
            <div className="h-7 animate-pulse rounded-md bg-muted" />
            <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
            <div className="h-4 w-4/5 animate-pulse rounded bg-muted" />
            <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="h-10 shrink-0 animate-pulse border-b border-border/60 bg-muted/25" />
            <div className="h-10 shrink-0 animate-pulse border-b border-border/60 bg-card/60" />
            <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-border/60 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
              <div className="flex flex-col gap-2.5 p-4">
                <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
                <div className="h-3.5 w-5/6 animate-pulse rounded bg-muted/80" />
                <div className="h-3.5 w-3/4 animate-pulse rounded bg-muted/80" />
                <div className="h-3.5 w-2/3 animate-pulse rounded bg-muted/80" />
              </div>
              <div className="hidden flex-col gap-3 p-6 lg:flex">
                <div className="h-6 w-1/2 animate-pulse rounded bg-muted" />
                <div className="h-3.5 w-full animate-pulse rounded bg-muted/80" />
                <div className="h-3.5 w-4/5 animate-pulse rounded bg-muted/80" />
              </div>
            </div>
            <div className="h-8 shrink-0 animate-pulse border-t border-border/60 bg-muted/25" />
          </div>
        </div>
      </div>
    );
  }

  const clampedSidebarWidth = Math.max(200, Math.min(380, ui.sidebarWidth));
  const clampedSplitRatio = Math.max(0.25, Math.min(0.75, ui.splitRatio));

  return (
    <ToastProvider>
      <div className="flex flex-col gap-3">
        <ToolDetailHeader
          title="Markdown"
          description="Local-first Markdown editor with live preview, diagrams, math, export, and sharing."
          icon={FileText}
          actions={
            <>
              <HeaderIconButton
                label={ui.sidebarOpen ? "Hide Explorer" : "Show Explorer"}
                shortcut="⌘\"
                active={ui.sidebarOpen}
                onClick={() => setUi((p) => ({ ...p, sidebarOpen: !p.sidebarOpen }))}
              >
                <PanelLeft className="size-4" />
              </HeaderIconButton>
              <div
                role="group"
                aria-label="View mode"
                className="inline-flex items-center rounded-lg border border-border/60 bg-muted/60 p-0.5"
              >
                {(
                  [
                    { id: "edit", label: "Edit", icon: Pencil },
                    { id: "split", label: "Split", icon: Columns2 },
                    { id: "preview", label: "Preview", icon: Eye },
                  ] as const
                ).map(({ id, label, icon: SegIcon }) => {
                  const isActive = viewMode === id;
                  return (
                    <TooltipProvider key={id}>
                      <Tooltip>
                        <TooltipTrigger
                          render={
                            <button
                              type="button"
                              aria-pressed={isActive}
                              disabled={!activeId}
                              onClick={() => setViewMode(id)}
                              className={
                                "inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs transition-colors disabled:pointer-events-none disabled:opacity-45 " +
                                (isActive
                                  ? "bg-background font-medium text-foreground shadow-2xs"
                                  : "text-muted-foreground hover:text-foreground")
                              }
                            >
                              <SegIcon className="size-3.5" />
                              <span className="hidden xl:inline">{label}</span>
                            </button>
                          }
                        />
                        <TooltipContent>
                          <span>{label}</span>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  );
                })}
              </div>
              <Separator orientation="vertical" className="mx-0.5 h-5" />
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1.5 text-xs"
                      aria-label="New"
                      title="New"
                    >
                      <Plus className="size-3.5" />
                      <span className="hidden sm:inline">New</span>
                    </Button>
                  }
                />
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => void createDoc()}>New document</DropdownMenuItem>
                  <DropdownMenuItem onClick={openFilePicker}>From files</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setGithubOpen(true)}>From GitHub</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => void createDoc({ text: welcomeMarkdown, title: "Welcome" })}>
                    Welcome template
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button type="button" variant="ghost" size="icon-sm" aria-label="Export" title="Export">
                      <Download className="size-4" />
                    </Button>
                  }
                />
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onClick={() => {
                      if (activeId) exportMarkdown(activeDoc?.title ?? activeTemp?.title ?? "document", activeText);
                    }}
                  >
                    Markdown
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setExportHtmlOpen(true)}>HTML</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setExportPdfOpen(true)}>PDF</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setExportImageOpen(true)}>Image</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button type="button" variant="ghost" size="icon-sm" aria-label="Share" title="Share">
                      <Share2 className="size-4" />
                    </Button>
                  }
                />
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={copyMarkdown}>Copy Markdown (⇧⌘C)</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setShareOpen(true)}>Share snapshot link</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setLiveOpen(true)}>Live Share session</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              {liveSession ? <PresenceBarLazy awareness={liveSession.awareness} /> : null}
              <Separator orientation="vertical" className="mx-0.5 h-5" />
              <HeaderIconButton
                label="Outline"
                active={rightDock === "outline"}
                disabled={!activeId}
                onClick={() => setRightDock((d) => (d === "outline" ? null : "outline"))}
              >
                <ListTree className="size-4" />
              </HeaderIconButton>
              <HeaderIconButton
                label="Comments"
                active={rightDock === "comments"}
                disabled={!activeId}
                badge={openThreadsCount > 0 ? openThreadsCount : undefined}
                onClick={() => {
                  const root = previewRootRef.current;
                  const selection = root ? anchorFromSelection(root, activeText) : null;
                  if (rightDock === "comments") {
                    if (selection) {
                      startComment();
                    } else {
                      setRightDock(null);
                    }
                  } else if (selection) {
                    startComment();
                  } else {
                    setRightDock("comments");
                  }
                }}
              >
                <MessageSquare className="size-4" />
              </HeaderIconButton>
              <HeaderIconButton
                label={expandedView ? "Exit full view" : "Expand view"}
                active={expandedView}
                onClick={() => void toggleFullscreen()}
              >
                {expandedView ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
              </HeaderIconButton>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button type="button" variant="ghost" size="icon-sm" aria-label="Settings" title="Settings">
                      <Settings className="size-4" />
                    </Button>
                  }
                />
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
                    {theme === "dark" ? "Light mode" : "Dark mode"}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setUi((p) => ({ ...p, scrollSync: !p.scrollSync }))}>
                    {ui.scrollSync ? "Disable Sync scroll" : "Enable Sync scroll"}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() =>
                      setUi((p) => ({ ...p, direction: p.direction === "ltr" ? "rtl" : "ltr" }))
                    }
                  >
                    Direction: {ui.direction.toUpperCase()}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => setStylingOpen(true)}>Preview Styling</DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      workspace.setPrivateMode(!snapshot.privateMode);
                      setUi((p) => ({ ...p }));
                    }}
                  >
                    {snapshot.privateMode ? "Disable Private mode" : "Private mode"}
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setStorageOpen(true)}>Storage &amp; Backup</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setTrashOpen(true)}>Trash</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setAboutOpen(true)}>About Markdown Studio</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() =>
                      setConfirmState({
                        title: "Reset workspace?",
                        description: "Deletes all documents, folders, trash, and settings.",
                        action: "Reset",
                        destructive: true,
                        run: () => void workspace.resetAll(),
                      })
                    }
                  >
                    Reset workspace
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          }
        />
        <div
          className={
            "relative flex min-h-[540px] gap-0 overflow-hidden rounded-xl border border-border/70 bg-background shadow-sm " +
            (expandedView ? "fixed inset-0 z-50 h-dvh rounded-none border-0" : "h-[calc(100dvh-10.25rem)]")
          }
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
        >
          {ui.sidebarOpen && !wide ? (
            <div
              className="absolute inset-0 z-30 bg-black/25 backdrop-blur-[1px]"
              aria-hidden="true"
              onClick={() => setUi((p) => ({ ...p, sidebarOpen: false }))}
            />
          ) : null}
          {ui.sidebarOpen ? (
            <div
              className={
                wide
                  ? "relative shrink-0 border-r border-border/60"
                  : "absolute inset-y-0 left-0 z-40 w-72 max-w-[85%] border-r border-border bg-background shadow-xl"
              }
              style={wide ? { width: clampedSidebarWidth } : undefined}
            >
              <Explorer
                selectedDocId={activeId}
                selection={explorerSel}
                onSelectionChange={setExplorerSel}
                onOpenDoc={openDoc}
                onNewDoc={(folderId, root) => setNewDocState({ folderId, root })}
                onNewFolder={(parentId, root) => setNewFolderState({ parentId, root })}
                onRenameDoc={(id) => {
                  const doc = snapshot.docs[id];
                  if (doc) setRenameState({ kind: "doc", id, name: doc.title });
                }}
                onRenameFolder={(id) => {
                  const folder = snapshot.folders[id];
                  if (folder) setRenameState({ kind: "folder", id, name: folder.name });
                }}
                onDuplicate={(id) => void workspace.duplicate(id).then((nid) => openDoc(nid))}
                onFavorite={(id) => {
                  const doc = snapshot.docs[id];
                  if (doc) workspace.updateMeta(id, { favorite: !doc.favorite });
                }}
                onDownloadDoc={(id) => {
                  const doc = snapshot.docs[id];
                  if (!doc) return;
                  void workspace.getText(id).then((text) => {
                    saveBlob(new Blob([text], { type: "text/markdown;charset=utf-8" }), `${doc.title || "document"}.md`);
                  });
                }}
                onDownloadZip={(ids) => {
                  void import("../_lib/storage/workspace-store").then((m) =>
                    m.buildDocsZip(ids.length > 0 ? ids : [activeId].filter((v): v is string => Boolean(v))).then((blob) => saveBlob(blob, "documents.zip"))
                  );
                }}
                onDeleteDocs={(ids) => {
                  setConfirmState({ title: `Delete ${ids.length} document(s)?`, description: "They move to Trash for 30 days.", action: "Delete", destructive: true, run: () => void workspace.deleteDocs(ids) });
                }}
                onDeleteFolder={(id) => {
                  setConfirmState({ title: "Delete folder?", description: "Documents inside move to the root.", action: "Delete", destructive: true, run: () => void workspace.deleteFolder(id) });
                }}
                onMove={(ids) => setMoveState({ ids })}
                onImportFiles={() => openFilePicker()}
                onUnlockSecret={() => setSecretMode(snapshot.secretExists ? "unlock" : "create")}
                onCreateSecret={() => setSecretMode("create")}
                filter={ui.sidebarFilter}
                onFilterChange={(f) => setUi((p) => ({ ...p, sidebarFilter: f }))}
                search={search}
                onSearchChange={setSearch}
              />
              {wide ? (
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Resize Explorer"
                  tabIndex={0}
                  onPointerDown={(e) => {
                    const startX = e.clientX;
                    const startWidth = clampedSidebarWidth;
                    const target = e.currentTarget;
                    target.setPointerCapture(e.pointerId);
                    const onMove = (ev: PointerEvent) => {
                      const next = Math.max(200, Math.min(380, startWidth + (ev.clientX - startX)));
                      setUi((p) => ({ ...p, sidebarWidth: next }));
                    };
                    const onUp = (ev: PointerEvent) => {
                      if (target.hasPointerCapture(ev.pointerId)) {
                        target.releasePointerCapture(ev.pointerId);
                      }
                      target.removeEventListener("pointermove", onMove);
                      target.removeEventListener("pointerup", onUp);
                    };
                    target.addEventListener("pointermove", onMove);
                    target.addEventListener("pointerup", onUp);
                  }}
                  onDoubleClick={() => setUi((p) => ({ ...p, sidebarWidth: 252 }))}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowLeft") {
                      e.preventDefault();
                      setUi((p) => ({ ...p, sidebarWidth: Math.max(200, p.sidebarWidth - 16) }));
                    } else if (e.key === "ArrowRight") {
                      e.preventDefault();
                      setUi((p) => ({ ...p, sidebarWidth: Math.min(380, p.sidebarWidth + 16) }));
                    }
                  }}
                  className="group absolute inset-y-0 -right-1 z-20 flex w-2 cursor-col-resize select-none items-center justify-center focus:outline-none"
                >
                  <div className="h-full w-px bg-transparent transition-colors group-hover:bg-primary/60 group-focus-visible:bg-primary/60" />
                </div>
              ) : null}
            </div>
          ) : null}
          <div className="flex min-w-0 flex-1 flex-col">
            <TabBar
              tabs={tabs}
              activeId={activeId}
              onActivate={setActiveId}
              onNewDoc={() => void createDoc()}
              onClose={closeTab}
              onCloseOthers={(id) => {
                setTabIds((prev) => prev.filter((t) => t === id));
                setActiveId(id);
              }}
              onCloseRight={(id) => {
                const idx = tabIds.indexOf(id);
                const drop = tabIds.slice(idx + 1);
                for (const t of drop) closeTab(t);
              }}
              onCloseLeft={(id) => {
                const idx = tabIds.indexOf(id);
                const drop = tabIds.slice(0, idx);
                for (const t of drop) closeTab(t);
              }}
              onCloseAll={() => {
                setTabIds([]);
                setActiveId(null);
              }}
              onReorder={(from, to) => {
                setTabIds((prev) => {
                  const next = [...prev];
                  const [moved] = next.splice(from, 1);
                  next.splice(to, 0, moved);
                  return next;
                });
              }}
            />
            {activeId ? (
              <div
                ref={splitContainerRef}
                className={"flex min-h-0 flex-1 " + (wide ? "flex-row" : "flex-col")}
              >
                {viewMode !== "preview" ? (
                  <div
                    className={
                      "relative flex min-h-0 min-w-0 flex-1 flex-col " +
                      (viewMode === "split" && !wide ? "border-b border-border/60" : "")
                    }
                    style={viewMode === "split" && wide ? { flex: clampedSplitRatio } : undefined}
                  >
                    <EditorToolbar
                      readOnly={activeReadOnly}
                      onInsertDiagram={() => setDiagramOpen(true)}
                    />
                    <div className="min-h-0 flex-1">
                      <Editor
                        ref={editorRefCallback}
                        docId={activeId}
                        initialText={activeText}
                        readOnly={activeReadOnly || Boolean(liveSession && liveSession.role === "view")}
                        direction={ui.direction}
                        extensions={activeLiveExtensions}
                        onChange={(text) => {
                          if (liveTextRef.current) return;
                          setTexts((prev) => ({ ...prev, [activeId]: text }));
                          if (!activeTemp) workspace.setText(activeId, text);
                          if (liveSession?.role === "host") {
                            liveTextRef.current = true;
                            liveSession.ytext.delete(0, liveSession.ytext.length);
                            liveSession.ytext.insert(0, text);
                            liveTextRef.current = false;
                          }
                        }}
                        onScrollRatio={onEditorScroll}
                        onCursorLine={setCursorLine}
                        onNewFile={() => void createDoc()}
                      />
                    </div>
                    <FindPanel view={findView} docked={findDocked} onDockedChange={setFindDocked} />
                  </div>
                ) : null}
                {viewMode === "split" && wide ? (
                  <div
                    role="separator"
                    aria-orientation="vertical"
                    aria-label="Resize Editor and Preview"
                    tabIndex={0}
                    onPointerDown={(e) => {
                      const container = splitContainerRef.current;
                      if (!container) return;
                      const rect = container.getBoundingClientRect();
                      const target = e.currentTarget;
                      target.setPointerCapture(e.pointerId);
                      const onMove = (ev: PointerEvent) => {
                        if (rect.width <= 0) return;
                        const next = Math.max(0.25, Math.min(0.75, (ev.clientX - rect.left) / rect.width));
                        setUi((p) => ({ ...p, splitRatio: next }));
                      };
                      const onUp = (ev: PointerEvent) => {
                        if (target.hasPointerCapture(ev.pointerId)) {
                          target.releasePointerCapture(ev.pointerId);
                        }
                        target.removeEventListener("pointermove", onMove);
                        target.removeEventListener("pointerup", onUp);
                      };
                      target.addEventListener("pointermove", onMove);
                      target.addEventListener("pointerup", onUp);
                    }}
                    onDoubleClick={() => setUi((p) => ({ ...p, splitRatio: 0.5 }))}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowLeft") {
                        e.preventDefault();
                        setUi((p) => ({ ...p, splitRatio: Math.max(0.25, p.splitRatio - 0.05) }));
                      } else if (e.key === "ArrowRight") {
                        e.preventDefault();
                        setUi((p) => ({ ...p, splitRatio: Math.min(0.75, p.splitRatio + 0.05) }));
                      }
                    }}
                    className="group z-20 -mx-1 flex w-2 shrink-0 cursor-col-resize select-none items-center justify-center focus:outline-none"
                  >
                    <div className="h-full w-px bg-border/60 transition-colors group-hover:bg-primary/60 group-focus-visible:bg-primary/60" />
                  </div>
                ) : null}
                {viewMode !== "edit" ? (
                  <div
                    className="flex min-h-0 min-w-0 flex-1 flex-col bg-background"
                    style={viewMode === "split" && wide ? { flex: 1 - clampedSplitRatio } : undefined}
                  >
                    <div className="@container flex h-10 shrink-0 items-center justify-between gap-2 overflow-hidden border-b border-border/60 bg-card/50 px-3">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="shrink-0 text-xs font-medium text-muted-foreground">Preview</span>
                        {activeReadOnly ? (
                          <span className="shrink-0 rounded-md border border-border/60 bg-muted/60 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                            Read-only
                          </span>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => setRightDock((d) => (d === "outline" ? null : "outline"))}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border/60 bg-muted/40 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                          title="Toggle Outline"
                        >
                          <ListTree className="size-3" />
                          <span>{rendered.headings.length}</span>
                          <span className="hidden @[360px]:inline">
                            {rendered.headings.length === 1 ? "heading" : "headings"}
                          </span>
                        </button>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          aria-pressed={ui.scrollSync}
                          aria-label="Toggle scroll sync"
                          onClick={() => setUi((p) => ({ ...p, scrollSync: !p.scrollSync }))}
                          className={
                            "inline-flex h-6 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors " +
                            (ui.scrollSync
                              ? "border-border bg-muted text-foreground"
                              : "border-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground")
                          }
                          title="Toggle scroll sync"
                        >
                          <ArrowLeftRight className="size-3" />
                          <span className="hidden @[450px]:inline">Scroll sync</span>
                        </button>
                        <button
                          type="button"
                          aria-label="Comment on selected text"
                          onClick={startComment}
                          className="inline-flex h-6 items-center gap-1 rounded-md border border-transparent px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
                          title="Comment on selected text"
                        >
                          <MessageSquarePlus className="size-3" />
                          <span className="hidden @[450px]:inline">Comment</span>
                        </button>
                      </div>
                    </div>
                    <style>{previewCssText}</style>
                    <Preview
                      html={rendered.html}
                      headings={rendered.headings}
                      visual={visual}
                      theme={theme}
                      direction={ui.direction}
                      onReady={(root) => {
                        previewRootRef.current = root;
                      }}
                      onScrollRatio={onPreviewScroll}
                      scrollRef={setPreviewScrollRef}
                    />
                  </div>
                ) : null}
              </div>
            ) : (
              <QuickStart
                onNew={() => void createDoc()}
                onOpenFile={openFilePicker}
                onImportGithub={() => setGithubOpen(true)}
                onWelcome={() => void createDoc({ text: welcomeMarkdown, title: "Welcome" })}
                onExplore={() => setUi((p) => ({ ...p, sidebarOpen: true }))}
              />
            )}
            <StatusBar
              text={activeText}
              saving={snapshot.saving || importBusy}
              privateMode={snapshot.privateMode}
              cursorLine={cursorLine}
              viewMode={viewMode}
              readOnly={activeReadOnly}
              scrollSync={ui.scrollSync}
              onToggleScrollSync={() => setUi((p) => ({ ...p, scrollSync: !p.scrollSync }))}
              direction={ui.direction}
              onToggleDirection={() =>
                setUi((p) => ({ ...p, direction: p.direction === "ltr" ? "rtl" : "ltr" }))
              }
            />
            <div aria-live="polite" className="sr-only">
              {activeReadOnly ? "This document is read-only" : ""}
            </div>
          </div>
          {rightDock === "outline" && activeId ? (
            <OutlinePanel
              headings={rendered.headings}
              markdownText={activeText}
              onJump={jumpToLine}
              onClose={() => setRightDock(null)}
              width={ui.outlineWidth}
              onWidthChange={(w) => setUi((p) => ({ ...p, outlineWidth: w }))}
            />
          ) : null}
          {rightDock === "comments" && activeId ? (
            <CommentsPanel
              threads={activeThreads}
              onChange={updateThreads}
              onClose={() => {
                setRightDock(null);
              }}
              anchorRequest={commentAnchor}
              currentName={liveSession ? liveName || "Author" : "Author"}
              liveMode={Boolean(liveSession)}
              width={ui.outlineWidth}
              onWidthChange={(w) => setUi((p) => ({ ...p, outlineWidth: w }))}
            />
          ) : null}
        </div>
      </div>
      {storageError ? (
        <div role="alertdialog" aria-label="Storage unavailable" className="rounded-xl border border-destructive/50 p-4 text-sm">
          Storage is unavailable (private browsing?). The workspace runs in private mode: edits are kept in memory only.
        </div>
      ) : null}
      <LinkDialog open={linkOpen} onOpenChange={setLinkOpen} view={findView} />
      <ImageDialog />
      <TableDialog />
      <ReferenceDialog />
      <AlertDialog />
      <SymbolsDialog />
      <EmojiDialog />
      <DiagramInsertDialog
        open={diagramOpen}
        onOpenChange={setDiagramOpen}
        onInsert={(code) => editorRef.current?.replaceSelection(code)}
        visual={visual}
      />
      <GithubImportDialog open={githubOpen} onOpenChange={setGithubOpen} />
      <MediaConsentHost />
      <ExportHtmlDialog open={exportHtmlOpen} onOpenChange={setExportHtmlOpen} getPreviewRoot={() => previewRootRef.current} title={activeDoc?.title ?? activeTemp?.title ?? "document"} text={activeText} />
      <ExportImageDialog open={exportImageOpen} onOpenChange={setExportImageOpen} getPreviewRoot={() => previewRootRef.current} title={activeDoc?.title ?? activeTemp?.title ?? "document"} />
      <ExportPdfDialog open={exportPdfOpen} onOpenChange={setExportPdfOpen} getPreviewRoot={() => previewRootRef.current} title={activeDoc?.title ?? activeTemp?.title ?? "document"} text={activeText} />
      <ShareDialog open={shareOpen} onOpenChange={setShareOpen} title={activeDoc?.title ?? activeTemp?.title ?? "document"} text={activeText} temporary={Boolean(activeTemp)} liveActive={Boolean(liveSession)} />
      <StorageBackupDialog open={storageOpen} onOpenChange={setStorageOpen} />
      <TrashDialog open={trashOpen} onOpenChange={setTrashOpen} />
      <PreviewStylingDialog open={stylingOpen} onOpenChange={setStylingOpen} value={visual} onChange={setVisual} />
      <AboutDialog
        open={aboutOpen}
        onOpenChange={setAboutOpen}
        onShowReleaseNotes={() => {
          const tempId = "release:notes";
          setTemps((prev) => ({ ...prev, [tempId]: { id: tempId, title: "Release Notes", text: releaseNotesMarkdown, mode: "view", kind: "release" } }));
          setTabIds((prev) => (prev.includes(tempId) ? prev : [...prev, tempId]));
          setActiveId(tempId);
          try {
            localStorage.setItem(LS.seenReleaseNotes, APP_VERSION);
          } catch {
            /* ignore */
          }
        }}
      />
      {renameState ? (
        <RenameDialog
          open
          onOpenChange={(v) => {
            if (!v) setRenameState(null);
          }}
          initial={renameState.name}
          title={renameState.kind === "doc" ? "Rename document" : "Rename folder"}
          onRename={(name) => {
            if (renameState.kind === "doc") workspace.updateMeta(renameState.id, { title: name });
            else workspace.renameFolder(renameState.id, name);
          }}
        />
      ) : null}
      {newDocState ? (
        <NewItemDialog
          open
          onOpenChange={(v) => {
            if (!v) setNewDocState(null);
          }}
          title="New document"
          placeholder="Document title"
          actionLabel="Create"
          onCreate={(name) => void createDoc({ title: name, folderId: newDocState.folderId, root: newDocState.root })}
        />
      ) : null}
      {newFolderState ? (
        <NewItemDialog
          open
          onOpenChange={(v) => {
            if (!v) setNewFolderState(null);
          }}
          title="New folder"
          placeholder="Folder name"
          actionLabel="Create"
          onCreate={(name) => void workspace.createFolder(name, newFolderState.parentId, newFolderState.root)}
        />
      ) : null}
      {moveState ? (
        <MoveDialog
          open
          onOpenChange={(v) => {
            if (!v) setMoveState(null);
          }}
          destinations={destinations}
          onMove={(d) => void workspace.moveDocs(moveState.ids, d.id, d.root)}
        />
      ) : null}
      {confirmState ? (
        <ConfirmDialog
          open
          onOpenChange={(v) => {
            if (!v) setConfirmState(null);
          }}
          title={confirmState.title}
          description={confirmState.description}
          actionLabel={confirmState.action}
          destructive={confirmState.destructive}
          onConfirm={confirmState.run}
        />
      ) : null}
      {secretMode ? (
        <SecretUnlockDialog
          open
          onOpenChange={(v) => {
            if (!v) setSecretMode(null);
          }}
          mode={secretMode}
          onSubmit={async (password) => {
            if (secretMode === "create") {
              await workspace.createSecret(password);
              return true;
            }
            return workspace.unlockSecret(password);
          }}
        />
      ) : null}
      {liveOpen || liveSession ? (
        <LiveShareDialogLazy
          open={liveOpen}
          onOpenChange={setLiveOpen}
          docId={activeId ?? ""}
          text={activeText}
          threads={activeThreads}
          name={liveName}
          onNameChange={setLiveName}
          onSession={(s) => {
            setLiveSession(s);
            s.onStatus((status) => {
              if (status === "ended") setLiveEndedOpen(true);
              if (status === "expired") setLiveExpiredOpen(true);
            });
          }}
        />
      ) : null}
      {shareErrorOpen ? (
        <ConfirmDialog
          open
          onOpenChange={(v) => {
            if (!v) setShareErrorOpen(false);
          }}
          title="Share error"
          description="This share link is invalid or expired."
          actionLabel="Try again"
          onConfirm={() => setShareErrorOpen(false)}
        />
      ) : null}
      {liveExpiredOpen ? (
        <ConfirmDialog
          open
          onOpenChange={(v) => {
            if (!v) {
              setLiveExpiredOpen(false);
              setLiveSession(null);
            }
          }}
          title="Live session unavailable"
          description="The session ended or the room does not exist."
          actionLabel="Close"
          onConfirm={() => setLiveSession(null)}
        />
      ) : null}
      {liveEndedOpen ? (
        <ConfirmDialog
          open
          onOpenChange={(v) => {
            if (!v) {
              setLiveEndedOpen(false);
              setLiveSession(null);
            }
          }}
          title="Host ended this session"
          description="The live session was ended by the host."
          actionLabel="Close"
          onConfirm={() => setLiveSession(null)}
        />
      ) : null}
      <span className="hidden" data-testid="workspace-ready">
        {APP_VERSION}
      </span>
    </ToastProvider>
  );
}

function HeaderIconButton({
  label,
  shortcut,
  onClick,
  active,
  disabled,
  badge,
  children,
}: {
  label: string;
  shortcut?: string;
  onClick(): void;
  active?: boolean;
  disabled?: boolean;
  badge?: number;
  children: React.ReactNode;
}) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={label}
              aria-pressed={active}
              disabled={disabled}
              onClick={onClick}
              className={
                "relative " +
                (active ? "bg-muted text-foreground ring-1 ring-border/70" : "")
              }
            >
              {children}
              {badge !== undefined && badge > 0 ? (
                <span className="absolute -right-0.5 -top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[#c5030c] px-1 text-[9px] font-semibold leading-none text-white">
                  {badge > 99 ? "99+" : badge}
                </span>
              ) : null}
            </Button>
          }
        />
        <TooltipContent>
          <span>{label}</span>
          {shortcut ? (
            <kbd className="rounded bg-background/20 px-1 py-0.5 text-[10px]">
              {shortcut}
            </kbd>
          ) : null}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export { FileText };
