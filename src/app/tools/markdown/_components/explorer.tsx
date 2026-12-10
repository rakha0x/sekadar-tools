"use client";

import { useState, useSyncExternalStore } from "react";
import {
  ChevronDown,
  ChevronRight,
  FilePlus2,
  FileText,
  FolderPlus,
  Lock,
  Search,
  Star,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  naturalCompare,
  workspace,
  type WorkspaceState,
} from "../_lib/storage/workspace-store";
import type { DocMeta, Folder, Root } from "../_lib/types";
import { cn } from "@/lib/utils";

export interface ExplorerSelection {
  docIds: string[];
  folderId: string | null;
  root: Root;
}

export function Explorer({
  selectedDocId,
  selection,
  onSelectionChange,
  onOpenDoc,
  onNewDoc,
  onNewFolder,
  onRenameDoc,
  onRenameFolder,
  onDuplicate,
  onFavorite,
  onDownloadDoc,
  onDownloadZip,
  onDeleteDocs,
  onDeleteFolder,
  onMove,
  onImportFiles,
  onUnlockSecret,
  onCreateSecret,
  filter,
  onFilterChange,
  search,
  onSearchChange,
}: {
  selectedDocId: string | null;
  selection: ExplorerSelection;
  onSelectionChange(sel: ExplorerSelection): void;
  onOpenDoc(id: string, beside?: boolean): void;
  onNewDoc(folderId: string | null, root: Root): void;
  onNewFolder(parentId: string | null, root: Root): void;
  onRenameDoc(id: string): void;
  onRenameFolder(id: string): void;
  onDuplicate(id: string): void;
  onFavorite(id: string): void;
  onDownloadDoc(id: string): void;
  onDownloadZip(ids: string[]): void;
  onDeleteDocs(ids: string[]): void;
  onDeleteFolder(id: string): void;
  onMove(ids: string[]): void;
  onImportFiles(root: Root, folderId: string | null): void;
  onUnlockSecret(): void;
  onCreateSecret(): void;
  filter: "all" | "recent" | "favs";
  onFilterChange(f: "all" | "recent" | "favs"): void;
  search: string;
  onSearchChange(s: string): void;
}) {
  const state = useSyncExternalStore(workspace.subscribe, workspace.getSnapshot);

  return (
    <div className="flex h-full flex-col" data-testid="explorer">
      <ExplorerSearch value={search} onChange={onSearchChange} />
      <ExplorerFilters filter={filter} onChange={onFilterChange} />
      <div className="min-h-0 flex-1 overflow-auto py-1">
        <ExplorerRoot
          title="Workspace"
          root="workspace"
          state={state}
          filter={filter}
          search={search}
          selectedDocId={selectedDocId}
          selection={selection}
          onSelectionChange={onSelectionChange}
          onOpenDoc={onOpenDoc}
          onNewDoc={onNewDoc}
          onNewFolder={onNewFolder}
          onRenameDoc={onRenameDoc}
          onRenameFolder={onRenameFolder}
          onDuplicate={onDuplicate}
          onFavorite={onFavorite}
          onDownloadDoc={onDownloadDoc}
          onDownloadZip={onDownloadZip}
          onDeleteDocs={onDeleteDocs}
          onDeleteFolder={onDeleteFolder}
          onMove={onMove}
          onImportFiles={onImportFiles}
          secretLocked={false}
          onUnlockSecret={onUnlockSecret}
          onCreateSecret={onCreateSecret}
        />
        <ExplorerRoot
          title="Secret Workspace"
          root="secret"
          state={state}
          filter={filter}
          search={search}
          selectedDocId={selectedDocId}
          selection={selection}
          onSelectionChange={onSelectionChange}
          onOpenDoc={onOpenDoc}
          onNewDoc={onNewDoc}
          onNewFolder={onNewFolder}
          onRenameDoc={onRenameDoc}
          onRenameFolder={onRenameFolder}
          onDuplicate={onDuplicate}
          onFavorite={onFavorite}
          onDownloadDoc={onDownloadDoc}
          onDownloadZip={onDownloadZip}
          onDeleteDocs={onDeleteDocs}
          onDeleteFolder={onDeleteFolder}
          onMove={onMove}
          onImportFiles={onImportFiles}
          secretLocked={!state.secretUnlocked}
          onUnlockSecret={onUnlockSecret}
          onCreateSecret={onCreateSecret}
        />
      </div>
    </div>
  );
}

function ExplorerSearch({
  value,
  onChange,
}: {
  value: string;
  onChange(s: string): void;
}) {
  return (
    <div className="relative px-2 pt-2">
      <Search className="absolute top-1/2 left-4 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search…"
        aria-label="Search documents"
        className="h-7 pl-7 text-xs"
      />
    </div>
  );
}

function ExplorerFilters({
  filter,
  onChange,
}: {
  filter: "all" | "recent" | "favs";
  onChange(f: "all" | "recent" | "favs"): void;
}) {
  const tabs = [
    { value: "all", label: "All" },
    { value: "recent", label: "Recent" },
    { value: "favs", label: "Favs" },
  ] as const;
  return (
    <div className="flex gap-1 px-2 py-1.5" role="tablist" aria-label="Explorer filter">
      {tabs.map((t) => (
        <Button
          key={t.value}
          type="button"
          role="tab"
          aria-selected={filter === t.value}
          variant={filter === t.value ? "secondary" : "ghost"}
          size="xs"
          onClick={() => onChange(t.value)}
        >
          {t.label}
        </Button>
      ))}
    </div>
  );
}

function filterDocs(
  docs: DocMeta[],
  filter: "all" | "recent" | "favs",
  search: string
): DocMeta[] {
  const term = search.trim().toLowerCase();
  let list = docs;
  if (filter === "favs") list = list.filter((d) => d.favorite);
  if (filter === "recent") list = [...list].sort((a, b) => b.lastOpenedAt - a.lastOpenedAt).slice(0, 30);
  if (term) list = list.filter((d) => d.title.toLowerCase().includes(term));
  return [...list].sort((a, b) => naturalCompare(a.title, b.title));
}

function ExplorerRoot(props: {
  title: string;
  root: Root;
  state: WorkspaceState;
  filter: "all" | "recent" | "favs";
  search: string;
  selectedDocId: string | null;
  selection: ExplorerSelection;
  onSelectionChange(sel: ExplorerSelection): void;
  onOpenDoc(id: string, beside?: boolean): void;
  onNewDoc(folderId: string | null, root: Root): void;
  onNewFolder(parentId: string | null, root: Root): void;
  onRenameDoc(id: string): void;
  onRenameFolder(id: string): void;
  onDuplicate(id: string): void;
  onFavorite(id: string): void;
  onDownloadDoc(id: string): void;
  onDownloadZip(ids: string[]): void;
  onDeleteDocs(ids: string[]): void;
  onDeleteFolder(id: string): void;
  onMove(ids: string[]): void;
  onImportFiles(root: Root, folderId: string | null): void;
  secretLocked: boolean;
  onUnlockSecret(): void;
  onCreateSecret(): void;
}) {
  const { title, root, state, secretLocked } = props;
  const [collapsed, setCollapsed] = useState(false);
  const docs = Object.values(state.docs).filter((d) => d.root === root);
  const folders = Object.values(state.folders).filter((f) => f.root === root);
  const visibleDocs = filterDocs(docs, props.filter, props.search);
  const rootDocs = visibleDocs.filter((d) => d.folderId === null);

  return (
    <section aria-label={title} className="px-1 py-1">
      <div className="flex items-center gap-1 px-1">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={collapsed ? `Expand ${title}` : `Collapse ${title}`}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((v) => !v)}
        >
          {collapsed ? <ChevronRight className="size-3.5" /> : <ChevronDown className="size-3.5" />}
        </Button>
        {secretLocked ? <Lock className="size-3.5 text-muted-foreground" /> : null}
        <span className="min-w-0 flex-1 truncate text-xs font-medium">{title}</span>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={`New file in ${title}`}
          onClick={() => props.onNewDoc(null, root)}
        >
          <FilePlus2 className="size-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={`New folder in ${title}`}
          onClick={() => props.onNewFolder(null, root)}
        >
          <FolderPlus className="size-3.5" />
        </Button>
      </div>
      {collapsed ? null : secretLocked ? (
        <div className="flex flex-col gap-1 px-3 py-2">
          <p className="text-xs text-muted-foreground">Locked</p>
          <div className="flex gap-1">
            <Button type="button" size="xs" variant="outline" onClick={() => props.onUnlockSecret?.()}>
              Unlock
            </Button>
            <Button type="button" size="xs" variant="ghost" onClick={() => props.onCreateSecret?.()}>
              {state.secretExists ? "Reset" : "Create"}
            </Button>
          </div>
        </div>
      ) : (
        <ul className="mt-0.5">
          {folders
            .filter((f) => f.parentId === null)
            .sort((a, b) => naturalCompare(a.name, b.name))
            .map((folder) => (
              <FolderNode key={folder.id} folder={folder} depth={0} {...props} state={state} />
            ))}
          {rootDocs.map((doc) => (
            <DocNode key={doc.id} doc={doc} {...props} />
          ))}
        </ul>
      )}
    </section>
  );
}

function FolderNode({
  folder,
  depth,
  state,
  ...props
}: {
  folder: Folder;
  depth: number;
  state: WorkspaceState;
} & Omit<Parameters<typeof ExplorerRoot>[0], "title" | "root" | "state" | "secretLocked" | "onUnlockSecret" | "onCreateSecret">) {
  const [open, setOpen] = useState(true);
  const docs = Object.values(state.docs).filter(
    (d) => d.folderId === folder.id && d.root === folder.root
  );
  const visibleDocs = filterDocs(docs, props.filter, props.search);
  const children = Object.values(state.folders)
    .filter((f) => f.parentId === folder.id)
    .sort((a, b) => naturalCompare(a.name, b.name));
  const selected = props.selection.folderId === folder.id;

  const select = (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey) {
      props.onSelectionChange({
        docIds: props.selection.docIds,
        folderId: folder.id,
        root: folder.root,
      });
    } else {
      props.onSelectionChange({ docIds: [], folderId: folder.id, root: folder.root });
    }
  };

  return (
    <li>
      <ContextMenu>
        <ContextMenuTrigger
          render={
            <div
              role="treeitem"
              aria-expanded={open}
              aria-selected={selected}
              onClick={select}
              onDoubleClick={() => props.onRenameFolder(folder.id)}
              className={cn(
                "flex cursor-pointer items-center gap-1 rounded px-1 py-1 text-xs hover:bg-muted",
                selected && "bg-muted"
              )}
              style={{ paddingLeft: 4 + depth * 12 }}
            >
              <button
                type="button"
                aria-label={open ? "Collapse folder" : "Expand folder"}
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen((v) => !v);
                }}
                className="rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                {open ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
              </button>
              <span className="min-w-0 flex-1 truncate font-medium">{folder.name}</span>
            </div>
          }
        />
        <ContextMenuContent>
          <ContextMenuItem onClick={() => props.onNewDoc(folder.id, folder.root)}>
            New file
          </ContextMenuItem>
          <ContextMenuItem onClick={() => props.onNewFolder(folder.id, folder.root)}>
            New folder
          </ContextMenuItem>
          <ContextMenuItem onClick={() => props.onRenameFolder(folder.id)}>
            Rename
          </ContextMenuItem>
          <ContextMenuItem onClick={() => void props.onDownloadZip([])}>
            Download ZIP
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem onClick={() => props.onDeleteFolder(folder.id)}>
            Delete
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
      {open ? (
        <ul>
          {children.map((child) => (
            <FolderNode key={child.id} folder={child} depth={depth + 1} state={state} {...props} />
          ))}
          {visibleDocs.map((doc) => (
            <DocNode key={doc.id} doc={doc} depth={depth + 1} {...props} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function DocNode({
  doc,
  depth = 0,
  selectedDocId,
  selection,
  onSelectionChange,
  onOpenDoc,
  onRenameDoc,
  onDuplicate,
  onFavorite,
  onDownloadDoc,
  onDownloadZip,
  onDeleteDocs,
  onMove,
}: {
  doc: DocMeta;
  depth?: number;
  selectedDocId: string | null;
  selection: ExplorerSelection;
  onSelectionChange(sel: ExplorerSelection): void;
  onOpenDoc(id: string, beside?: boolean): void;
  onRenameDoc(id: string): void;
  onDuplicate(id: string): void;
  onFavorite(id: string): void;
  onDownloadDoc(id: string): void;
  onDownloadZip(ids: string[]): void;
  onDeleteDocs(ids: string[]): void;
  onMove(ids: string[]): void;
}) {
  const active = selectedDocId === doc.id;
  const multi = selection.docIds.includes(doc.id);

  const click = (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey) {
      const next = multi
        ? selection.docIds.filter((id) => id !== doc.id)
        : [...selection.docIds, doc.id];
      onSelectionChange({ ...selection, docIds: next });
    } else if (e.shiftKey && selection.docIds.length > 0) {
      onSelectionChange({ ...selection, docIds: [...selection.docIds, doc.id] });
    } else {
      onOpenDoc(doc.id);
    }
  };

  return (
    <li>
      <ContextMenu>
        <ContextMenuTrigger
          render={
            <div
              role="treeitem"
              aria-selected={active}
              onClick={click}
              onDoubleClick={() => onRenameDoc(doc.id)}
              title={doc.title}
              className={cn(
                "flex cursor-pointer items-center gap-1.5 rounded px-1 py-1 text-xs hover:bg-muted",
                active && "bg-muted font-medium"
              )}
              style={{ paddingLeft: 4 + depth * 12 }}
            >
              {doc.favorite ? (
                <Star className="size-3.5 fill-current text-amber-500" />
              ) : (
                <FileText className="size-3.5 text-muted-foreground" />
              )}
              <span className="min-w-0 flex-1 truncate">{doc.title}</span>
            </div>
          }
        />
        <ContextMenuContent>
          <ContextMenuItem onClick={() => onOpenDoc(doc.id)}>Open</ContextMenuItem>
          <ContextMenuItem onClick={() => onOpenDoc(doc.id, true)}>Open beside</ContextMenuItem>
          <ContextMenuItem onClick={() => onRenameDoc(doc.id)}>Rename</ContextMenuItem>
          <ContextMenuItem onClick={() => onDuplicate(doc.id)}>Duplicate</ContextMenuItem>
          <ContextMenuItem onClick={() => onFavorite(doc.id)}>
            {doc.favorite ? "Unfavorite" : "Favorite"}
          </ContextMenuItem>
          <ContextMenuItem onClick={() => onMove([doc.id])}>Move</ContextMenuItem>
          <ContextMenuItem onClick={() => onDownloadDoc(doc.id)}>Download .md</ContextMenuItem>
          <ContextMenuItem onClick={() => onDownloadZip([doc.id])}>Download ZIP</ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem onClick={() => onDeleteDocs(multi ? selection.docIds : [doc.id])}>
            Delete
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    </li>
  );
}
