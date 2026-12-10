"use client";

import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import {
  buildDocsZip,
  buildFolderZip,
  naturalCompare,
  workspace,
} from "../../_lib/storage/workspace-store";
import type { DocMeta, Folder } from "../../_lib/types";
import { saveBlob } from "../../_lib/export/filenames";

function docPath(doc: DocMeta, folders: Record<string, Folder>): string {
  const parts: string[] = [];
  let folderId = doc.folderId;
  while (folderId) {
    const folder = folders[folderId];
    if (!folder) break;
    parts.unshift(folder.name);
    folderId = folder.parentId;
  }
  return [...parts, doc.title].join("/");
}

export function StorageBackupDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
}) {
  const [usage, setUsage] = useState<{
    usage: number;
    quota: number;
    normalDocs: number;
    secretDocs: number;
  } | null>(null);
  const [includeSecret, setIncludeSecret] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    void workspace
      .storageUsage()
      .then(setUsage)
      .catch(() => setUsage(null));
  }, [open ]);

  const download = async () => {
    setBusy(true);
    try {
      const blob = await workspace.exportBackup({ includeSecret });
      saveBlob(blob, "markdown-backup.zip");
      toast({ title: "Backup downloaded", variant: "success" });
    } catch (error) {
      toast({
        title: "Backup failed",
        description: error instanceof Error ? error.message : String(error),
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  const importFile = async (file: File) => {
    setBusy(true);
    try {
      await workspace.importBackup(file);
      toast({ title: "Backup imported", variant: "success" });
      onOpenChange(false);
    } catch (error) {
      toast({
        title: "Import failed",
        description: error instanceof Error ? error.message : String(error),
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Storage &amp; Backup</DialogTitle>
          <DialogDescription>
            {usage
              ? `${usage.normalDocs} documents${usage.secretDocs > 0 ? `, ${usage.secretDocs} secret` : ""} · ${(usage.usage / 1024 / 1024).toFixed(1)} MB of ${(usage.quota / 1024 / 1024).toFixed(0)} MB`
              : "Workspace storage"}
          </DialogDescription>
        </DialogHeader>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={includeSecret}
            onChange={(e) => setIncludeSecret(e.target.checked)}
            className="size-4 accent-current"
            aria-label="Include Secret Workspace"
          />
          Include Secret Workspace (encrypted)
        </label>
        <DialogFooter>
          <Button variant="outline" onClick={() => void download()} disabled={busy}>
            Download Backup
          </Button>
          <Button
            onClick={() => fileRef.current?.click()}
            disabled={busy}
          >
            Import Backup
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void importFile(file);
              e.target.value = "";
            }}
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function TrashDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
}) {
  const [records, setRecords] = useState<
    { id: string; kind: string; title: string; deletedAt: number }[]
  >([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void workspace
      .listTrash()
      .then((list) => {
        if (cancelled) return;
        setQuery("");
        setSelected(new Set());
        setRecords(
          list
            .map((r) => ({
              id: r.id,
              kind: r.kind,
              title:
                r.kind === "doc" && "title" in (r.payload as object)
                  ? String((r.payload as { title?: string }).title ?? r.id)
                  : r.id,
              deletedAt: r.deletedAt,
            }))
            .sort((a, b) => naturalCompare(a.title, b.title))
        );
      })
      .catch(() => {
        if (!cancelled) setRecords([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open ]);

  const filtered = records.filter((r) =>
    r.title.toLowerCase().includes(query.trim().toLowerCase())
  );

  const restore = async (ids: string[]) => {
    setBusy(true);
    try {
      await workspace.restoreTrash(ids);
      setRecords((prev) => prev.filter((r) => !ids.includes(r.id)));
      setSelected(new Set());
      toast({ title: "Restored", variant: "success" });
    } catch (error) {
      toast({
        title: "Restore failed",
        description: error instanceof Error ? error.message : String(error),
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  const purge = async (ids: string[] | "all") => {
    setBusy(true);
    try {
      await workspace.purgeTrash(ids);
      if (ids === "all") {
        setRecords([]);
        setSelected(new Set());
      } else {
        setRecords((prev) => prev.filter((r) => !ids.includes(r.id)));
        setSelected(new Set());
      }
      toast({ title: "Deleted permanently", variant: "success" });
    } catch (error) {
      toast({
        title: "Delete failed",
        description: error instanceof Error ? error.message : String(error),
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Trash</DialogTitle>
          <DialogDescription>
            Deleted documents are kept for 30 days.
          </DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="absolute top-1/2 left-2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search trash…"
            className="pl-8"
          />
        </div>
        <div className="flex max-h-64 flex-col gap-1 overflow-auto">
          {filtered.length === 0 ? (
            <p className="px-1 py-3 text-xs text-muted-foreground">
              Trash is empty
            </p>
          ) : (
            filtered.map((r) => (
              <label
                key={r.id}
                className="flex items-center gap-2 rounded px-2 py-1 text-sm hover:bg-muted"
              >
                <input
                  type="checkbox"
                  checked={selected.has(r.id)}
                  onChange={(e) =>
                    setSelected((prev) => {
                      const next = new Set(prev);
                      if (e.target.checked) next.add(r.id);
                      else next.delete(r.id);
                      return next;
                    })
                  }
                  className="size-4 accent-current"
                  aria-label={`Select ${r.title}`}
                />
                <span className="min-w-0 flex-1 truncate">{r.title}</span>
                <span className="text-xs text-muted-foreground">
                  {new Date(r.deletedAt).toLocaleDateString("en-US")}
                </span>
              </label>
            ))
          )}
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            disabled={busy || selected.size === 0}
            onClick={() => void restore([...selected])}
          >
            Restore
          </Button>
          <Button
            variant="outline"
            disabled={busy || selected.size === 0}
            onClick={() => void purge([...selected])}
          >
            Delete permanently
          </Button>
          <Button
            variant="destructive"
            disabled={busy || records.length === 0}
            onClick={() => void purge("all")}
          >
            Empty Trash
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export async function downloadDocZip(
  doc: DocMeta,
  folders: Record<string, Folder>
): Promise<void> {
  const blob = await buildDocsZip([doc.id]);
  const name = docPath(doc, folders).replace(/\//g, "-") || "document";
  saveBlob(blob, `${name}.zip`);
  void folders;
}

export async function downloadFolderZip(folderId: string): Promise<void> {
  const blob = await buildFolderZip(folderId);
  saveBlob(blob, "folder.zip");
}
