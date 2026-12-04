export interface PluginUpdateStatus {
  currentVersion: string;
  latestVersion: string | null;
  latestCommit?: string;
  latestCommitFull?: string;
  latestCommitMessage?: string;
  updateAvailable: boolean;
  checkedAt: string;
  source: "github-release" | "github-main" | "error";
  repoUrl: string;
  releaseUrl: string;
  installSpec: string;
  releaseNotes?: string;
  error?: string;
}

export interface UpdateCheckerOptions {
  currentVersion: string;
  owner?: string;
  repo?: string;
  branch?: string;
  fetcher?: (input: string | URL, init?: RequestInit) => Promise<Response>;
  cacheTtlMs?: number;
}

const USER_AGENT = "dsh-ai-game-server/0.1.0 (GitHub update checker)";

export function normalizeVersion(raw: string): string {
  return raw.trim().replace(/^v/i, "");
}

export function compareSemver(a: string, b: string): number {
  const parse = (v: string) => {
    const clean = normalizeVersion(v);
    const [corePart = "0.0.0", prePart] = clean.split("-", 2);
    const nums = corePart.split(".").map((n) => Number.parseInt(n, 10) || 0);
    return {
      major: nums[0] ?? 0,
      minor: nums[1] ?? 0,
      patch: nums[2] ?? 0,
      pre: prePart ?? "",
    };
  };

  const pa = parse(a);
  const pb = parse(b);
  if (pa.major !== pb.major) return pa.major > pb.major ? 1 : -1;
  if (pa.minor !== pb.minor) return pa.minor > pb.minor ? 1 : -1;
  if (pa.patch !== pb.patch) return pa.patch > pb.patch ? 1 : -1;
  if (!pa.pre && pb.pre) return 1;
  if (pa.pre && !pb.pre) return -1;
  if (pa.pre !== pb.pre) return pa.pre > pb.pre ? 1 : -1;
  return 0;
}

export class GitHubUpdateChecker {
  private readonly owner: string;
  private readonly repo: string;
  private readonly branch: string;
  private readonly fetcher: (input: string | URL, init?: RequestInit) => Promise<Response>;
  private readonly cacheTtlMs: number;
  private cached: { status: PluginUpdateStatus; expiresAt: number } | undefined;

  constructor(private readonly options: UpdateCheckerOptions) {
    this.owner = options.owner ?? "yubboo";
    this.repo = options.repo ?? "dsh-ai-game-server";
    this.branch = options.branch ?? "main";
    this.fetcher = options.fetcher ?? fetch;
    this.cacheTtlMs = options.cacheTtlMs ?? 5 * 60_000;
  }

  async check(force = false): Promise<PluginUpdateStatus> {
    const now = Date.now();
    if (!force && this.cached && now < this.cached.expiresAt) {
      return this.cached.status;
    }

    const repoUrl = `https://github.com/${this.owner}/${this.repo}`;
    const installSpec = repoUrl;
    const currentVersion = normalizeVersion(this.options.currentVersion);
    const checkedAt = new Date().toISOString();

    // 1. Run official GitHub Release check & latest branch commit check in parallel to reduce latency.
    const [relOutcome, commitOutcome] = await Promise.allSettled([
      this.fetcher(`https://api.github.com/repos/${this.owner}/${this.repo}/releases/latest`, {
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "application/vnd.github+json",
        },
        signal: AbortSignal.timeout(6_000),
      }),
      this.fetcher(`https://api.github.com/repos/${this.owner}/${this.repo}/commits/${this.branch}`, {
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "application/vnd.github+json",
        },
        signal: AbortSignal.timeout(6_000),
      }),
    ]);

    if (relOutcome.status === "fulfilled" && relOutcome.value.ok) {
      try {
        const rel = (await relOutcome.value.json()) as {
          tag_name?: string;
          html_url?: string;
          body?: string;
        };
        if (rel.tag_name) {
          const latestVersion = normalizeVersion(rel.tag_name);
          const status: PluginUpdateStatus = {
            currentVersion,
            latestVersion,
            updateAvailable: compareSemver(latestVersion, currentVersion) > 0,
            checkedAt,
            source: "github-release",
            repoUrl,
            releaseUrl: rel.html_url || `${repoUrl}/releases`,
            installSpec,
            ...(rel.body ? { releaseNotes: rel.body.slice(0, 600) } : {}),
          };
          this.cached = { status, expiresAt: now + this.cacheTtlMs };
          return status;
        }
      } catch {
        // Fall through to branch package.json check.
      }
    }

    let fullSha: string | undefined;
    let latestCommit: string | undefined;
    let latestCommitMessage: string | undefined;
    if (commitOutcome.status === "fulfilled" && commitOutcome.value.ok) {
      try {
        const commitData = (await commitOutcome.value.json()) as {
          sha?: string;
          commit?: { message?: string };
        };
        if (commitData.sha) {
          fullSha = commitData.sha;
          latestCommit = commitData.sha.slice(0, 7);
        }
        const firstLine = commitData.commit?.message?.split(/\r?\n/, 1)[0]?.trim();
        if (firstLine) latestCommitMessage = firstLine.slice(0, 80);
      } catch {
        // Optional commit metadata; fall back to branch ref.
      }
    }

    // 2. Fetch package.json pinned to the exact latest commit SHA (avoids 5-minute raw.githubusercontent.com CDN lag).
    const ref = fullSha ?? this.branch;
    const candidateUrls: Array<{ url: string; accept: string }> = [
      {
        url: `https://api.github.com/repos/${this.owner}/${this.repo}/contents/package.json?ref=${encodeURIComponent(ref)}`,
        accept: "application/vnd.github.raw+json",
      },
      {
        url: `https://raw.githubusercontent.com/${this.owner}/${this.repo}/${encodeURIComponent(ref)}/package.json${force && !fullSha ? `?t=${now}` : ""}`,
        accept: "application/json",
      },
    ];

    let lastError = "无法获取 GitHub package.json";
    for (const candidate of candidateUrls) {
      try {
        const pkgRes = await this.fetcher(candidate.url, {
          headers: {
            "User-Agent": USER_AGENT,
            Accept: candidate.accept,
            "Cache-Control": "no-cache",
          },
          signal: AbortSignal.timeout(6_000),
        });
        if (!pkgRes.ok) {
          lastError = `GitHub 返回 HTTP ${pkgRes.status}`;
          continue;
        }
        const pkg = (await pkgRes.json()) as { version?: string; content?: string; encoding?: string };
        let version = pkg.version;
        if (!version && pkg.content && pkg.encoding === "base64") {
          const decoded = JSON.parse(Buffer.from(pkg.content, "base64").toString("utf8")) as { version?: string };
          version = decoded.version;
        }
        if (version) {
          const latestVersion = normalizeVersion(version);
          const status: PluginUpdateStatus = {
            currentVersion,
            latestVersion,
            ...(latestCommit ? { latestCommit } : {}),
            ...(fullSha ? { latestCommitFull: fullSha } : {}),
            ...(latestCommitMessage ? { latestCommitMessage } : {}),
            updateAvailable: compareSemver(latestVersion, currentVersion) > 0,
            checkedAt,
            source: "github-main",
            repoUrl,
            releaseUrl: `${repoUrl}/commits/${this.branch}`,
            installSpec,
          };
          this.cached = { status, expiresAt: now + this.cacheTtlMs };
          return status;
        }
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
      }
    }

    return {
      currentVersion,
      latestVersion: null,
      updateAvailable: false,
      checkedAt,
      source: "error",
      repoUrl,
      releaseUrl: repoUrl,
      installSpec,
      error: lastError,
    };
  }
}
