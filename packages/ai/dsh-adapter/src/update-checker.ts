export interface PluginUpdateStatus {
  currentVersion: string;
  latestVersion: string | null;
  latestCommit?: string;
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

    // 1. Prefer official GitHub Release tag if available.
    try {
      const relRes = await this.fetcher(
        `https://api.github.com/repos/${this.owner}/${this.repo}/releases/latest`,
        {
          headers: {
            "User-Agent": USER_AGENT,
            Accept: "application/vnd.github+json",
          },
          signal: AbortSignal.timeout(8_000),
        },
      );
      if (relRes.ok) {
        const rel = (await relRes.json()) as {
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
      }
    } catch {
      // Fall through to raw package.json check on default branch.
    }

    // 2. Fallback to package.json on default branch (works even before first GitHub Release).
    try {
      const bust = force ? `?t=${now}` : "";
      const pkgRes = await this.fetcher(
        `https://raw.githubusercontent.com/${this.owner}/${this.repo}/${this.branch}/package.json${bust}`,
        {
          headers: { "User-Agent": USER_AGENT, Accept: "application/json", "Cache-Control": "no-cache" },
          signal: AbortSignal.timeout(8_000),
        },
      );
      if (pkgRes.ok) {
        const pkg = (await pkgRes.json()) as { version?: string };
        if (pkg.version) {
          const latestVersion = normalizeVersion(pkg.version);
          let latestCommit: string | undefined;
          let latestCommitMessage: string | undefined;
          try {
            const commitRes = await this.fetcher(
              `https://api.github.com/repos/${this.owner}/${this.repo}/commits/${this.branch}`,
              {
                headers: { "User-Agent": USER_AGENT, Accept: "application/vnd.github+json" },
                signal: AbortSignal.timeout(5_000),
              },
            );
            if (commitRes.ok) {
              const commitData = (await commitRes.json()) as {
                sha?: string;
                commit?: { message?: string };
              };
              if (commitData.sha) latestCommit = commitData.sha.slice(0, 7);
              const firstLine = commitData.commit?.message?.split(/\r?\n/, 1)[0]?.trim();
              if (firstLine) latestCommitMessage = firstLine.slice(0, 80);
            }
          } catch {
            // Optional commit metadata; ignore if rate-limited or offline.
          }
          const status: PluginUpdateStatus = {
            currentVersion,
            latestVersion,
            ...(latestCommit ? { latestCommit } : {}),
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
      }
      throw new Error(`GitHub 返回 HTTP ${pkgRes.status}`);
    } catch (error) {
      return {
        currentVersion,
        latestVersion: null,
        updateAvailable: false,
        checkedAt,
        source: "error",
        repoUrl,
        releaseUrl: repoUrl,
        installSpec,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
}
