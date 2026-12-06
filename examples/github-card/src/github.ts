import type { GitHubSnapshot } from "./types";

const API_ROOT = "https://api.github.com";
const CACHE_PREFIX = "atlas:github-card:";
const REQUEST_TIMEOUT_MS = 8000;

export interface CachedSnapshot {
  snapshot: GitHubSnapshot;
  savedAt: number;
}

interface RepoResponse {
  full_name?: string;
  description?: string | null;
  html_url?: string;
  stargazers_count?: number;
  forks_count?: number;
  open_issues_count?: number;
  language?: string | null;
}

interface CommitResponse {
  html_url?: string;
  commit?: {
    message?: string;
    author?: { name?: string; date?: string } | null;
  };
}

export function normalizeRepo(value: string): string {
  return value
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/\/+$/, "");
}

export function isValidRepo(value: string): boolean {
  return /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(normalizeRepo(value));
}

function cacheKey(repo: string): string {
  return `${CACHE_PREFIX}${repo.toLowerCase()}`;
}

export function readCache(repo: string): CachedSnapshot | null {
  try {
    const raw = localStorage.getItem(cacheKey(repo));
    if (!raw) return null;

    const parsed = JSON.parse(raw) as CachedSnapshot;
    if (!parsed?.snapshot || typeof parsed.savedAt !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(repo: string, snapshot: GitHubSnapshot) {
  try {
    localStorage.setItem(cacheKey(repo), JSON.stringify({ snapshot, savedAt: Date.now() }));
  } catch {
    // 配额不足时放弃缓存，不影响本次展示
  }
}

async function requestJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: "application/vnd.github+json" },
    signal,
  });

  if (!response.ok) {
    if (response.status === 404) throw new Error("仓库不存在，或为私有仓库");
    if (response.status === 403 || response.status === 429)
      throw new Error("GitHub 接口请求过于频繁，请稍后重试");
    throw new Error(`GitHub 接口返回 ${response.status}`);
  }

  return (await response.json()) as T;
}

async function load(repo: string, withCommit: boolean): Promise<GitHubSnapshot> {
  const encoded = repo
    .split("/")
    .map(encodeURIComponent)
    .join("/");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const [repoData, commits] = await Promise.all([
      requestJson<RepoResponse>(`${API_ROOT}/repos/${encoded}`, controller.signal),
      withCommit
        ? requestJson<CommitResponse[]>(
            `${API_ROOT}/repos/${encoded}/commits?per_page=1`,
            controller.signal,
          ).catch(() => [])
        : Promise.resolve([]),
    ]);

    const first = commits[0];
    const latestCommit = first
      ? {
          message: (first.commit?.message ?? "").split("\n")[0].trim(),
          author: first.commit?.author?.name ?? "",
          date: first.commit?.author?.date ?? "",
          url: first.html_url ?? repoData.html_url ?? "",
        }
      : null;

    return {
      fullName: repoData.full_name ?? repo,
      description: repoData.description ?? "",
      url: repoData.html_url ?? `https://github.com/${repo}`,
      stars: repoData.stargazers_count ?? 0,
      forks: repoData.forks_count ?? 0,
      openIssues: repoData.open_issues_count ?? 0,
      language: repoData.language ?? "",
      latestCommit,
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      throw new Error("请求超时，请检查网络");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

// 卡片选择器预览和首页实例会同时挂载，按仓库合并请求避免重复消耗限流额度
const inFlight = new Map<string, Promise<GitHubSnapshot>>();

export function fetchSnapshot(repo: string, withCommit: boolean): Promise<GitHubSnapshot> {
  const key = `${repo.toLowerCase()}:${withCommit ? 1 : 0}`;
  const existing = inFlight.get(key);
  if (existing) return existing;

  const task = load(repo, withCommit)
    .then((snapshot) => {
      // 无提交数据的快照不能覆盖带提交的缓存，否则开关切换后要重新请求
      const existing = readCache(repo)?.snapshot;
      if (snapshot.latestCommit || !existing?.latestCommit) writeCache(repo, snapshot);
      return snapshot;
    })
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, task);
  return task;
}
