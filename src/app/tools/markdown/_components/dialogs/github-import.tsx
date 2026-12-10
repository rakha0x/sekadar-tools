"use client";

import * as React from "react";
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileText,
  Folder,
  FolderOpen,
  GitBranch,
  KeyRound,
  Loader2,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { LIMITS } from "../../_lib/constants";
import {
  importFromGithub,
  listMarkdownFiles,
  parseGithubUrl,
  resolveRef,
  type GithubTreeEntry,
} from "../../_lib/import/github";
import {
  addToken,
  getTokenValue,
  listTokens,
  removeToken,
  type GithubToken,
} from "../../_lib/import/tokens";

interface TreeNode {
  name: string;
  path: string;
  children: TreeNode[];
  file?: GithubTreeEntry;
}

export function GithubImportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [tokens, setTokens] = React.useState<GithubToken[]>([]);
  const [tokenId, setTokenId] = React.useState("none");
  const [adding, setAdding] = React.useState(false);
  const [newName, setNewName] = React.useState("");
  const [newValue, setNewValue] = React.useState("");
  const [tokenBusy, setTokenBusy] = React.useState(false);

  const [phase, setPhase] = React.useState<"url" | "tree">("url");
  const [url, setUrl] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [discovering, setDiscovering] = React.useState(false);

  const [repo, setRepo] = React.useState<RepoInfo | null>(null);
  const [files, setFiles] = React.useState<GithubTreeEntry[]>([]);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [collapsed, setCollapsed] = React.useState<Set<string>>(new Set());
  const [search, setSearch] = React.useState("");
  const [importing, setImporting] = React.useState(false);

  const refreshTokens = React.useCallback(async () => {
    try {
      setTokens(await listTokens());
    } catch {
      // IndexedDB unavailable (e.g. private browsing): public imports still work.
    }
  }, []);

  React.useEffect(() => {
    if (open) void refreshTokens();
  }, [open, refreshTokens]);

  React.useEffect(() => {
    if (open) return;
    setPhase("url");
    setUrl("");
    setError(null);
    setRepo(null);
    setFiles([]);
    setSelected(new Set());
    setCollapsed(new Set());
    setSearch("");
    setImporting(false);
    setAdding(false);
    setNewName("");
    setNewValue("");
  }, [open]);

  const tokenValue = async (): Promise<string | undefined> => {
    if (tokenId === "none") return undefined;
    return (await getTokenValue(tokenId)) ?? undefined;
  };

  async function submitToken() {
    setTokenBusy(true);
    try {
      const created = await addToken(newName, newValue);
      setNewName("");
      setNewValue("");
      setAdding(false);
      await refreshTokens();
      setTokenId(created.id);
      toast({ title: "Access token added", variant: "success" });
    } catch (err) {
      toast({
        title: "Could not add access token",
        description: errorMessage(err),
        variant: "error",
      });
    } finally {
      setTokenBusy(false);
    }
  }

  async function removeSelectedToken() {
    if (tokenId === "none") return;
    try {
      await removeToken(tokenId);
      setTokenId("none");
      await refreshTokens();
      toast({ title: "Access token removed", variant: "success" });
    } catch (err) {
      toast({
        title: "Could not remove access token",
        description: errorMessage(err),
        variant: "error",
      });
    }
  }

  async function runImport(args: {
    owner: string;
    repo: string;
    sha: string;
    refLabel: string;
    paths: string[];
    token?: string;
  }): Promise<boolean> {
    const total = args.paths.length;
    const toastId = toast({
      title: `Importing from ${args.owner}/${args.repo}…`,
      description: `0 of ${total} files`,
      variant: "progress",
      progress: 0,
    });
    try {
      await importFromGithub(
        args.owner,
        args.repo,
        args.sha,
        args.refLabel,
        args.paths,
        args.token,
        (done, count) => {
          toast.update(toastId, {
            description: `${done} of ${count} files`,
            progress: count > 0 ? done / count : 1,
          });
        }
      );
      toast.update(toastId, {
        title: `Imported ${total} file${total === 1 ? "" : "s"}`,
        description: "Added to your workspace",
        variant: "success",
      });
      return true;
    } catch (err) {
      toast.update(toastId, {
        title: "Import failed",
        description: errorMessage(err),
        variant: "error",
      });
      return false;
    }
  }

  async function discover() {
    const parsed = parseGithubUrl(url);
    if (!parsed) {
      setError("Enter a github.com repository, folder, or file URL.");
      return;
    }
    setError(null);
    setPhase("tree");
    setDiscovering(true);
    try {
      const token = await tokenValue();
      const authedFetch: typeof fetch = token
        ? (input, init) => {
            const headers = new Headers(init?.headers);
            headers.set("Authorization", `Bearer ${token}`);
            return fetch(input, { ...init, headers });
          }
        : fetch;
      const resolved = await resolveRef(
        parsed.owner,
        parsed.repo,
        parsed.ref,
        authedFetch
      );

      if (parsed.kind === "blob") {
        if (!parsed.path || !/\.(md|markdown)$/i.test(parsed.path)) {
          setError("That link does not point at a Markdown file.");
          setPhase("url");
          return;
        }
        const ok = await runImport({
          owner: parsed.owner,
          repo: parsed.repo,
          sha: resolved.sha,
          refLabel: parsed.ref ?? "",
          paths: [parsed.path],
          token,
        });
        if (ok) onOpenChange(false);
        return;
      }

      const listing = await listMarkdownFiles(
        parsed.owner,
        parsed.repo,
        resolved.sha,
        parsed.path,
        token
      );
      if (listing.files.length === 0) {
        setError("No Markdown files were found at that location.");
        setPhase("url");
        return;
      }
      setRepo({
        owner: parsed.owner,
        repo: parsed.repo,
        ref: resolved.ref,
        sha: resolved.sha,
        explicitRef: Boolean(parsed.ref),
      });
      setFiles(listing.files);
      setSelected(new Set(listing.files.map((f) => f.path)));
      setCollapsed(new Set());
      setSearch("");
      if (listing.truncated) {
        toast({
          title: "Large repository",
          description:
            "GitHub truncated the file tree, so some folders may be missing.",
          variant: "info",
        });
      }
    } catch (err) {
      setError(errorMessage(err));
      setPhase("url");
    } finally {
      setDiscovering(false);
    }
  }

  async function doImport() {
    if (!repo) return;
    setImporting(true);
    try {
      const ok = await runImport({
        owner: repo.owner,
        repo: repo.repo,
        sha: repo.sha,
        refLabel: repo.explicitRef ? repo.ref : "",
        paths: [...selected],
        token: await tokenValue(),
      });
      if (ok) onOpenChange(false);
    } finally {
      setImporting(false);
    }
  }

  const tree = React.useMemo(() => buildTree(files), [files]);
  const visibleTree = React.useMemo(
    () => filterTree(tree, search.trim().toLowerCase()),
    [tree, search]
  );

  function toggleFile(path: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  function toggleFolder(path: string) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  function renderNodes(nodes: TreeNode[], depth: number): React.ReactNode {
    return nodes.map((node) => {
      const pad = { paddingLeft: depth * 16 + 8 };
      if (node.file) {
        return (
          <label
            key={node.path}
            className="flex items-center gap-2 rounded-md py-1 pr-2 text-sm hover:bg-muted"
            style={pad}
          >
            <input
              type="checkbox"
              className="size-3.5 accent-[#c5030c]"
              checked={selected.has(node.path)}
              onChange={() => toggleFile(node.path)}
            />
            <FileText className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate">{node.name}</span>
          </label>
        );
      }
      const isOpen = !collapsed.has(node.path);
      return (
        <div key={node.path}>
          <button
            type="button"
            className="flex w-full items-center gap-1.5 rounded-md py-1 pr-2 text-left text-sm hover:bg-muted"
            style={pad}
            onClick={() => toggleFolder(node.path)}
          >
            {isOpen ? (
              <ChevronDown className="size-3.5 shrink-0" />
            ) : (
              <ChevronRight className="size-3.5 shrink-0" />
            )}
            {isOpen ? (
              <FolderOpen className="size-3.5 shrink-0 text-[#c5030c]" />
            ) : (
              <Folder className="size-3.5 shrink-0 text-muted-foreground" />
            )}
            <span className="truncate">{node.name}</span>
          </button>
          {isOpen ? renderNodes(node.children, depth + 1) : null}
        </div>
      );
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(phase === "url" ? "sm:max-w-[520px]" : "sm:max-w-[760px]")}
      >
        <DialogHeader>
          <DialogTitle>Import from GitHub</DialogTitle>
          <DialogDescription>
            Paste a repository, folder, or file link. Only Markdown files are
            imported, and nothing is fetched until you confirm.
          </DialogDescription>
        </DialogHeader>

        {phase === "url" ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="github-url">Repository or file URL</Label>
              <Input
                id="github-url"
                value={url}
                placeholder="https://github.com/owner/repo"
                onChange={(e) => setUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void discover();
                  }
                }}
              />
              {error ? (
                <p className="text-xs text-destructive">{error}</p>
              ) : null}
            </div>

            <div className="flex flex-col gap-2 rounded-lg border p-3">
              <div className="flex items-center gap-2">
                <KeyRound className="size-3.5 text-muted-foreground" />
                <span className="text-xs font-medium">
                  Private repository access
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Select<string>
                  value={tokenId}
                  onValueChange={(value) => setTokenId(value ?? "none")}
                >
                  <SelectTrigger className="h-8 flex-1 text-sm">
                    <SelectValue placeholder="Public repositories only" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">
                      Public repositories only
                    </SelectItem>
                    {tokens.map((token) => (
                      <SelectItem key={token.id} value={token.id}>
                        {token.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  disabled={tokenId === "none"}
                  onClick={() => void removeSelectedToken()}
                  aria-label="Remove selected token"
                >
                  <Trash2 />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Access tokens are stored on this device. Tokens are sent only to
                api.github.com.
              </p>

              {adding ? (
                <div className="flex flex-col gap-2 border-t pt-3">
                  <Input
                    value={newName}
                    maxLength={LIMITS.githubTokenNameChars}
                    placeholder="Token name"
                    onChange={(e) => setNewName(e.target.value)}
                  />
                  <Input
                    value={newValue}
                    type="password"
                    placeholder="ghp_…"
                    onChange={(e) => setNewValue(e.target.value)}
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setAdding(false);
                        setNewName("");
                        setNewValue("");
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      disabled={
                        tokenBusy || !newName.trim() || !newValue.trim()
                      }
                      onClick={() => void submitToken()}
                    >
                      {tokenBusy ? (
                        <Loader2 className="animate-spin" />
                      ) : null}
                      Add
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={tokens.length >= LIMITS.githubTokens}
                  onClick={() => setAdding(true)}
                >
                  <Plus />
                  Add another access token
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {discovering ? (
              <RepoRowSkeleton />
            ) : repo ? (
              <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/40 px-3 py-2">
                <div className="flex min-w-0 items-center gap-2">
                  <GitBranch className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate text-sm font-medium">
                    {repo.owner}/{repo.repo}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge variant="secondary" title={repo.ref}>
                    {repo.ref}
                  </Badge>
                  <a
                    className="inline-flex items-center gap-1 text-xs text-[#c5030c] hover:underline"
                    href={`https://github.com/${repo.owner}/${repo.repo}/commit/${repo.sha}`}
                    target="_blank"
                    rel="noreferrer"
                    title={repo.sha}
                  >
                    {repo.sha.slice(0, 7)}
                    <ExternalLink className="size-3" />
                  </a>
                </div>
              </div>
            ) : null}

            {discovering ? (
              <TreeSkeleton />
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={search}
                      placeholder="Search files"
                      className="pl-8"
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setCollapsed(new Set(collectFolderPaths(tree)))
                    }
                  >
                    Collapse
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setCollapsed(new Set())}
                  >
                    Expand
                  </Button>
                </div>

                <div className="max-h-[340px] min-h-[120px] overflow-y-auto rounded-lg border p-1">
                  {visibleTree.length > 0 ? (
                    renderNodes(visibleTree, 0)
                  ) : (
                    <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                      No files match your search.
                    </p>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        <DialogFooter className="sm:justify-between">
          {phase === "url" ? (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button disabled={discovering || !url.trim()} onClick={() => void discover()}>
                {discovering ? <Loader2 className="animate-spin" /> : null}
                Continue
              </Button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => setSelected(new Set(files.map((f) => f.path)))}
                >
                  Select all
                </Button>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => setSelected(new Set())}
                >
                  Deselect all
                </Button>
                <span className="tabular-nums">{selected.size} selected</span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  disabled={importing}
                  onClick={() => {
                    setPhase("url");
                    setError(null);
                  }}
                >
                  <ArrowLeft />
                  Back
                </Button>
                <Button
                  disabled={importing || selected.size === 0 || discovering}
                  onClick={() => void doImport()}
                >
                  {importing ? <Loader2 className="animate-spin" /> : null}
                  Import
                </Button>
              </div>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface RepoInfo {
  owner: string;
  repo: string;
  ref: string;
  sha: string;
  explicitRef: boolean;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "Something went wrong.";
}

function buildTree(files: GithubTreeEntry[]): TreeNode[] {
  const root: TreeNode = { name: "", path: "", children: [] };
  for (const file of files) {
    const segments = file.path.split("/").filter(Boolean);
    let node = root;
    for (let i = 0; i < segments.length; i += 1) {
      const path = segments.slice(0, i + 1).join("/");
      let child = node.children.find((c) => c.path === path);
      if (!child) {
        child = { name: segments[i], path, children: [] };
        node.children.push(child);
      }
      if (i === segments.length - 1) child.file = file;
      node = child;
    }
  }
  sortTree(root.children);
  return root.children;
}

function sortTree(nodes: TreeNode[]): void {
  nodes.sort((a, b) => {
    const aFolder = a.file ? 1 : 0;
    const bFolder = b.file ? 1 : 0;
    if (aFolder !== bFolder) return aFolder - bFolder;
    return a.name.localeCompare(b.name);
  });
  for (const node of nodes) sortTree(node.children);
}

function filterTree(nodes: TreeNode[], query: string): TreeNode[] {
  if (!query) return nodes;
  const out: TreeNode[] = [];
  for (const node of nodes) {
    if (node.file) {
      if (node.path.toLowerCase().includes(query)) out.push(node);
    } else {
      const children = filterTree(node.children, query);
      if (children.length > 0) out.push({ ...node, children });
    }
  }
  return out;
}

function collectFolderPaths(nodes: TreeNode[]): string[] {
  const out: string[] = [];
  for (const node of nodes) {
    if (!node.file) {
      out.push(node.path);
      out.push(...collectFolderPaths(node.children));
    }
  }
  return out;
}

function RepoRowSkeleton() {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/40 px-3 py-2">
      <div className="h-4 w-40 animate-pulse rounded bg-muted-foreground/20" />
      <div className="h-5 w-20 animate-pulse rounded bg-muted-foreground/20" />
    </div>
  );
}

function TreeSkeleton() {
  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3">
      {[80, 60, 72, 48, 68].map((width, index) => (
        <div
          key={index}
          className="h-4 animate-pulse rounded bg-muted-foreground/20"
          style={{ width: `${width}%` }}
        />
      ))}
    </div>
  );
}
