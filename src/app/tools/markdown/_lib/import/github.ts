import { workspace } from "../storage/workspace-store";

/** A Markdown file selected in a GitHub import. */
export interface GithubSelection {
  path: string;
  sha: string;
}

export interface GithubRepoRef {
  owner: string;
  repo: string;
  /** Present for /tree/, /blob/ and raw.githubusercontent URLs. */
  ref?: string;
  /** Path within the repo, present for /tree/, /blob/ and raw URLs. */
  path?: string;
  /** Set for github.com /tree/ and /blob/ URLs (a blob imports a single file). */
  kind?: "tree" | "blob";
}

export interface GithubTreeEntry {
  path: string;
  sha: string;
  size: number;
}

/**
 * Parse `github.com/<o>/<r>`, `/tree/<ref>/<path>`, `/blob/<ref>/<path>`
 * and `raw.githubusercontent.com/<o>/<r>/<ref>/<path>` URLs. Returns null
 * for anything else.
 */
export function parseGithubUrl(url: string): GithubRepoRef | null {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  const host = parsed.hostname.toLowerCase();
  const segments = parsed.pathname.split("/").filter((s) => s.length > 0);

  if (host === "github.com") {
    if (segments.length < 2) return null;
    const [owner, repo, kind, ...rest] = segments;
    if (kind === "tree" || kind === "blob") {
      if (rest.length === 0) return { owner, repo, kind };
      // The ref may itself contain "/" (release/2.0): the first segment is
      // the ref, everything after it is the path.
      return {
        owner,
        repo,
        kind,
        ref: rest[0],
        path: rest.length > 1 ? rest.slice(1).join("/") : undefined,
      };
    }
    if (kind !== undefined) return null;
    return { owner, repo };
  }

  if (host === "raw.githubusercontent.com") {
    if (segments.length < 3) return null;
    const [owner, repo, ref] = segments;
    return {
      owner,
      repo,
      ref,
      path: segments.length > 3 ? segments.slice(3).join("/") : undefined,
    };
  }

  return null;
}

// ── GitHub rate limiting: 4 requests in flight, 100 ms between starts ──
const MAX_INFLIGHT = 4;
const MIN_SPACING_MS = 100;

let inflight = 0;
let nextStartAt = 0;
const waiters: Array<() => void> = [];

function acquireSlot(): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  const attempt = (): void => {
    if (inflight >= MAX_INFLIGHT) {
      waiters.push(attempt);
      return;
    }
    inflight += 1;
    const now = Date.now();
    const startAt = Math.max(now, nextStartAt);
    nextStartAt = startAt + MIN_SPACING_MS;
    setTimeout(resolve, startAt - now);
  };
  attempt();
  return promise;
}

function releaseSlot(): void {
  inflight -= 1;
  const next = waiters.shift();
  if (next) next();
}

async function throttledFetch(url: string, init?: RequestInit): Promise<Response> {
  await acquireSlot();
  try {
    return await fetch(url, init);
  } finally {
    releaseSlot();
  }
}

function githubFailure(res: Response, context: string): string {
  if (res.status === 404) {
    return `Not found: ${context}. Check the owner, repository, and ref.`;
  }
  if (res.status === 403 || res.status === 429) {
    return `GitHub rate limit reached. Try again in a minute.`;
  }
  if (res.status === 401) {
    return `GitHub rejected the access token.`;
  }
  return `GitHub request failed for ${context} (status ${res.status}).`;
}

/**
 * Resolve a ref to an immutable commit SHA. A ref containing "/" is tried
 * longest-prefix first (`release/2.0`, then `release`). Without a ref, the
 * repo's default branch is used.
 */
export async function resolveRef(
  owner: string,
  repo: string,
  ref?: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ sha: string; ref: string }> {
  const repoUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

  if (ref) {
    const parts = ref.split("/");
    for (let i = parts.length; i >= 1; i -= 1) {
      const candidate = parts.slice(0, i).join("/");
      const res = await fetchFn(
        `${repoUrl}/commits/${candidate.split("/").map(encodeURIComponent).join("/")}`,
        { headers: { Accept: "application/vnd.github+json" } },
      );
      if (res.status === 404) continue;
      if (!res.ok) throw new Error(githubFailure(res, candidate));
      const data = (await res.json()) as { sha?: string };
      if (data.sha) return { sha: data.sha, ref: candidate };
      throw new Error(`Could not resolve ref "${ref}" on ${owner}/${repo}.`);
    }
    throw new Error(`Could not resolve ref "${ref}" on ${owner}/${repo}.`);
  }

  const res = await fetchFn(repoUrl, {
    headers: { Accept: "application/vnd.github+json" },
  });
  if (!res.ok) throw new Error(githubFailure(res, `${owner}/${repo}`));
  const data = (await res.json()) as { default_branch?: string };
  if (!data.default_branch) {
    throw new Error(`No default branch found for ${owner}/${repo}.`);
  }
  return resolveRef(owner, repo, data.default_branch, fetchFn);
}

/**
 * List every `.md` / `.markdown` blob under `basePath` (repo root when
 * omitted) in the commit's tree. `token` unlocks private repositories.
 */
export async function listMarkdownFiles(
  owner: string,
  repo: string,
  sha: string,
  basePath?: string,
  token?: string,
): Promise<{ files: GithubTreeEntry[]; truncated: boolean }> {
  const headers: Record<string, string> = { Accept: "application/vnd.github+json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await throttledFetch(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(sha)}?recursive=1`,
    { headers },
  );
  if (!res.ok) throw new Error(githubFailure(res, `commit ${sha.slice(0, 7)}`));
  const data = (await res.json()) as {
    tree?: Array<{ path?: string; sha?: string; size?: number; type?: string }>;
    truncated?: boolean;
  };
  const base = (basePath ?? "").replace(/\/+$/, "");
  const files: GithubTreeEntry[] = [];
  for (const t of data.tree ?? []) {
    if (t.type !== "blob" || !t.path || !t.sha) continue;
    if (!/\.(md|markdown)$/i.test(t.path)) continue;
    if (base !== "" && !t.path.startsWith(`${base}/`)) continue;
    files.push({ path: t.path, sha: t.sha, size: t.size ?? 0 });
  }
  return { files, truncated: Boolean(data.truncated) };
}

/**
 * Fetch one file at an immutable commit SHA. Public files come from
 * raw.githubusercontent.com; with a token the file comes from the
 * contents API (the token is sent to api.github.com only).
 */
export async function fetchGithubFile(
  owner: string,
  repo: string,
  sha: string,
  path: string,
  token?: string,
): Promise<string> {
  const cleanPath = path.replace(/^\/+/, "");
  let res: Response;
  if (token) {
    res = await throttledFetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodeURIComponent(cleanPath)}?ref=${encodeURIComponent(sha)}`,
      {
        headers: {
          Accept: "application/vnd.github.raw+json",
          Authorization: `Bearer ${token}`,
        },
      },
    );
  } else {
    res = await throttledFetch(
      `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${sha}/${cleanPath.split("/").map(encodeURIComponent).join("/")}`,
    );
  }
  if (res.status === 404) throw new Error(`File not found: ${cleanPath}`);
  if (!res.ok) throw new Error(githubFailure(res, cleanPath));
  return res.text();
}

/**
 * Import Markdown files into the workspace. `refLabel` empty (default
 * branch) creates a top folder named after the repository; an explicit ref
 * creates `<repo>@<short-sha>`. Nested directories under the top folder are
 * recreated. No tabs are opened.
 */
export async function importFromGithub(
  owner: string,
  repo: string,
  sha: string,
  refLabel: string,
  paths: string[],
  token?: string,
  onProgress?: (done: number, total: number) => void,
): Promise<void> {
  const topFolder = refLabel ? `${repo}@${sha.slice(0, 7)}` : repo;

  // Find-or-create folders, memoised per (parent, name) so concurrent
  // workers don't duplicate them.
  const folderCache = new Map<string, Promise<string>>();
  const ensureFolder = (name: string, parentId: string | null): Promise<string> => {
    const key = `${parentId ?? "root"}::${name}`;
    let pending = folderCache.get(key);
    if (!pending) {
      pending = (async () => {
        const snap = workspace.getSnapshot();
        const existing = Object.values(snap.folders).find(
          (f) => f.name === name && f.parentId === parentId && f.root === "workspace",
        );
        if (existing) return existing.id;
        return workspace.createFolder(name, parentId, "workspace");
      })();
      folderCache.set(key, pending);
    }
    return pending;
  };

  const topFolderId = await ensureFolder(topFolder, null);

  const total = paths.length;
  let done = 0;
  const queue = [...paths];
  const workers: Promise<void>[] = [];
  for (let i = 0; i < Math.min(4, total); i += 1) {
    workers.push(
      (async () => {
        for (;;) {
          const path = queue.shift();
          if (!path) return;
          const text = await fetchGithubFile(owner, repo, sha, path, token);
          const segments = path.split("/").filter(Boolean);
          const fileName = segments.pop() ?? "document.md";
          let parentId: string | null = topFolderId;
          for (const dir of segments) {
            parentId = await ensureFolder(dir, parentId);
          }
          const title = fileName.replace(/\.(md|markdown)$/i, "") || fileName;
          await workspace.createDoc({ title, text, folderId: parentId, root: "workspace" });
          done += 1;
          onProgress?.(done, total);
        }
      })(),
    );
  }
  await Promise.all(workers);
}
