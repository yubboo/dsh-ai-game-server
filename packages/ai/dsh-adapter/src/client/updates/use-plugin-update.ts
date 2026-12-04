import { useCallback, useEffect, useState } from "react";
import type { UpdateStatus } from "../contract/types.js";

const OWN_PACKAGE_NAMES = new Set(["dsh-ai-game-server", "@dsh-ai-game-server/dsh-adapter"]);

export function isOwnBundleSubject(subject: unknown): boolean {
  if (!subject || typeof subject !== "object") return false;
  const s = subject as { kind?: string; pkg?: { name?: string }; id?: string };
  if (s.kind === "bundle" && s.pkg?.name && OWN_PACKAGE_NAMES.has(s.pkg.name)) return true;
  if (s.kind === "row" && s.pkg?.name && OWN_PACKAGE_NAMES.has(s.pkg.name)) return true;
  return false;
}

function getSubjectVersion(subject: unknown): string | undefined {
  if (!subject || typeof subject !== "object") return undefined;
  const s = subject as { pkg?: { version?: string } };
  const v = s.pkg?.version?.trim().replace(/^v/i, "");
  return v || undefined;
}

function compareSemverClient(a: string, b: string): number {
  const parse = (v: string) =>
    v
      .trim()
      .replace(/^v/i, "")
      .split("-", 1)[0]!
      .split(".")
      .map((n) => Number.parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i += 1) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da !== db) return da > db ? 1 : -1;
  }
  return 0;
}

export function resolveEffectiveStatus(status: UpdateStatus | null, subject: unknown): UpdateStatus | null {
  if (!status) return null;
  const subjectVer = getSubjectVersion(subject);
  if (!subjectVer || !status.latestVersion) return status;
  return {
    ...status,
    currentVersion: subjectVer,
    updateAvailable: compareSemverClient(status.latestVersion, subjectVer) > 0,
  };
}

export function usePluginUpdateStatus() {
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [updateMsg, setUpdateMsg] = useState("");

  const check = useCallback(async (force = false) => {
    setChecking(true);
    try {
      const res = await fetch(`/api/dsh-game-server/update-check${force ? "?force=1" : ""}`);
      if (!res.ok) {
        setStatus({
          currentVersion: "unknown",
          latestVersion: null,
          updateAvailable: false,
          checkedAt: new Date().toISOString(),
          source: "error",
          repoUrl: "https://github.com/yubboo/dsh-ai-game-server",
          releaseUrl: "https://github.com/yubboo/dsh-ai-game-server",
          installSpec: "https://github.com/yubboo/dsh-ai-game-server",
          error: `更新检查接口返回 HTTP ${res.status}`,
        });
        return;
      }
      const data = (await res.json()) as UpdateStatus;
      setStatus(data);
    } catch (err) {
      setStatus({
        currentVersion: "unknown",
        latestVersion: null,
        updateAvailable: false,
        checkedAt: new Date().toISOString(),
        source: "error",
        repoUrl: "https://github.com/yubboo/dsh-ai-game-server",
        releaseUrl: "https://github.com/yubboo/dsh-ai-game-server",
        installSpec: "https://github.com/yubboo/dsh-ai-game-server",
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setChecking(false);
    }
  }, []);

  const triggerUpdate = useCallback(async () => {
    setUpdating(true);
    setUpdateMsg("");
    try {
      const res = await fetch("/api/dsh-game-server/self-update", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        targetVersion?: string;
        application?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setUpdateMsg(`更新失败：${data.error ?? `HTTP ${res.status}`}`);
        return;
      }
      if (data.application === "restart-required") {
        setUpdateMsg(`✔ 已安装 v${data.targetVersion ?? ""}，当前环境未开启 HMR，请重启 DSH 生效。`);
      } else {
        setUpdateMsg(`✔ 已热更新到 v${data.targetVersion ?? ""}，正在自动刷新界面（无需重启 DSH）...`);
        setTimeout(() => {
          if (typeof window !== "undefined") window.location.reload();
        }, 800);
      }
    } catch (err) {
      setUpdateMsg(`更新失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setUpdating(false);
    }
  }, []);

  useEffect(() => {
    void check(false);
  }, [check]);

  return { status, checking, updating, updateMsg, check, triggerUpdate };
}
