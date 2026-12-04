import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { StateReply } from "../contract/types.js";
import { usePluginUpdateStatus } from "../updates/use-plugin-update.js";
import styles from "./GameServerPanel.module.css";

const CATEGORY_ZH: Record<string, string> = {
  vanilla: "原版端",
  plugin: "插件端",
  modded: "模组端",
  hybrid: "混合端",
  proxy: "群组端",
};

export function GameServerPanel() {
  const [state, setState] = useState<StateReply | null>(null);
  const [instanceId, setInstanceId] = useState("survival-main");
  const [core, setCore] = useState("paper");
  const [version, setVersion] = useState("1.21.4");
  const [port, setPort] = useState(25565);
  const [maxRamMb, setMaxRamMb] = useState(4096);
  const [eulaAccepted, setEulaAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [selectedLogs, setSelectedLogs] = useState<string[]>([]);
  const { status: updateStatus, checking: checkingUpdate, check: checkUpdate } = usePluginUpdateStatus();

  const loadState = useCallback(async () => {
    try {
      const res = await fetch("/api/dsh-game-server/state");
      const data = (await res.json()) as StateReply & { error?: string };
      if (!res.ok) throw new Error(data.error ?? "读取状态失败");
      setState(data);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void loadState();
    const timer = setInterval(() => void loadState(), 5000);
    return () => clearInterval(timer);
  }, [loadState]);

  const callApi = async (path: string, init?: RequestInit) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/dsh-game-server${path}`, {
        headers: { "Content-Type": "application/json" },
        ...init,
      });
      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok) throw new Error(String(data.error ?? `HTTP ${res.status}`));
      await loadState();
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleCheckEnv = async () => {
    const res = await callApi("/env-check", {
      method: "POST",
      body: JSON.stringify({ core, minecraftVersion: version }),
    });
    if (res) {
      setNotice(
        res.compatible
          ? `Java ${String(res.javaMajor)} 满足 ${core} ${version} 要求（最低 Java ${String(res.requiredJava)}）`
          : `Java 不兼容：当前 ${String(res.javaMajor ?? "未安装")}，需要 Java ${String(res.requiredJava)}+`,
      );
    }
  };

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (!eulaAccepted) {
      setError("创建 Minecraft 实例前必须先明确勾选同意 Mojang EULA");
      return;
    }
    const res = await callApi("/instances", {
      method: "POST",
      body: JSON.stringify({
        instanceId: instanceId.trim(),
        core,
        minecraftVersion: version.trim(),
        port,
        minRamMb: Math.min(1024, maxRamMb),
        maxRamMb,
        eulaAccepted: true,
      }),
    });
    if (res) setNotice(`实例 ${instanceId} 创建成功！`);
  };

  const handleInstanceAction = async (id: string, action: "start" | "stop" | "health" | "logs") => {
    const method = action === "start" || action === "stop" ? "POST" : "GET";
    const res = await callApi(`/instances/${encodeURIComponent(id)}/${action}`, { method });
    if (!res) return;
    if (action === "logs" && Array.isArray(res.lines)) {
      setSelectedLogs(res.lines as string[]);
      setNotice(`已读取 ${id} 最近 ${res.lines.length} 行日志`);
    } else if (typeof res.message === "string") {
      setNotice(`${id}: ${res.message}`);
    } else {
      setNotice(`${id} ${action} 完成`);
    }
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.card}>
        <div className={styles.head}>
          <h3 className={styles.title}>
            游戏服务器控制面板{state?.pluginVersion ? ` v${state.pluginVersion}` : ""}
          </h3>
          <div className={styles.row}>
            <button type="button" className={styles.btn} onClick={() => void checkUpdate(true)} disabled={checkingUpdate}>
              {checkingUpdate ? "检查中..." : "检查更新"}
            </button>
            <button type="button" className={styles.btn} onClick={() => void loadState()} disabled={busy}>
              刷新
            </button>
          </div>
        </div>
        <div className={styles.muted}>
          本地存储目录：{state?.instancesDir ?? "加载中..."} · 直接在左侧对话让大肥鱼查环境、开服、读日志排障
        </div>
        {updateStatus?.updateAvailable && updateStatus.latestVersion ? (
          <div className={`${styles.banner} ${styles.bannerOk}`} style={{ marginTop: 8 }}>
            发现新版本 <strong>v{updateStatus.latestVersion}</strong>（当前 v{updateStatus.currentVersion}）·{" "}
            <a href={updateStatus.releaseUrl} target="_blank" rel="noreferrer">
              查看 GitHub 更新
            </a>
          </div>
        ) : null}
      </div>

      {error ? <div className={`${styles.banner} ${styles.bannerErr}`}>{error}</div> : null}
      {notice ? <div className={`${styles.banner} ${styles.bannerOk}`}>{notice}</div> : null}

      <div className={styles.card}>
        <div className={styles.head}>
          <h3 className={styles.title}>Minecraft 五大类核心</h3>
        </div>
        <div className={styles.row}>
          {(state?.cores ?? []).map((item) => (
            <span
              key={item.id}
              className={`${styles.chip} ${item.implemented ? styles.chipReady : styles.chipPlanned}`}
            >
              {item.name} · {CATEGORY_ZH[item.category] ?? item.category}
              {item.implemented ? " · 已接入，待实测" : " (计划)"}
            </span>
          ))}
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.head}>
          <h3 className={styles.title}>创建本地实例</h3>
          <button type="button" className={styles.btn} onClick={() => void handleCheckEnv()} disabled={busy}>
            检测 Java 环境
          </button>
        </div>
        <form onSubmit={handleCreate}>
          <div className={styles.grid}>
            <input
              className={styles.input}
              value={instanceId}
              onChange={(e) => setInstanceId(e.target.value)}
              placeholder="实例 ID（如 survival-main）"
              required
            />
            <select className={styles.input} value={core} onChange={(e) => setCore(e.target.value)}>
              {(state?.cores ?? []).filter((item) => item.implemented).length === 0 && <option value="paper">Paper</option>}
              {(state?.cores ?? []).filter((item) => item.implemented).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}（{CATEGORY_ZH[item.category] ?? item.category} · 已接入，待实测）
                </option>
              ))}
            </select>
            <input
              className={styles.input}
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              placeholder="Minecraft 版本（如 1.21.4）"
              required
            />
            <input
              className={styles.input}
              type="number"
              value={port}
              onChange={(e) => setPort(Number(e.target.value) || 25565)}
              placeholder="端口"
            />
            <input
              className={styles.input}
              type="number"
              value={maxRamMb}
              onChange={(e) => setMaxRamMb(Number(e.target.value) || 4096)}
              placeholder="最大内存 (MB)"
            />
          </div>
          <label className={styles.eulaLabel}>
            <input
              type="checkbox"
              checked={eulaAccepted}
              onChange={(e) => setEulaAccepted(e.target.checked)}
            />
            <span>
              我已阅读并同意{" "}
              <a href="https://aka.ms/MinecraftEULA" target="_blank" rel="noreferrer">
                Mojang EULA
              </a>
            </span>
          </label>
          <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy}>
            {busy ? "执行中..." : "创建并校验 SHA-256"}
          </button>
        </form>
      </div>

      <div className={styles.card}>
        <div className={styles.head}>
          <h3 className={styles.title}>已托管实例 ({state?.instances.length ?? 0})</h3>
        </div>
        {(state?.instances.length ?? 0) === 0 ? (
          <div className={styles.muted}>暂无实例，可在上方创建或直接让大肥鱼协助开服。</div>
        ) : (
          <div className={styles.instanceList}>
            {state!.instances.map((inst) => (
              <div key={inst.instanceId} className={styles.instanceCard}>
                <div className={styles.head}>
                  <div>
                    <strong>{inst.instanceId}</strong>{" "}
                    <span className={styles.muted}>
                      {inst.core} {inst.minecraftVersion} · :{inst.port} · Java {inst.minimumJava}+
                    </span>
                  </div>
                  <span className={`${styles.chip} ${inst.state === "running" ? styles.chipReady : ""}`}>
                    {inst.state}
                  </span>
                </div>
                <div className={styles.row}>
                  <button
                    type="button"
                    className={styles.btn}
                    disabled={busy}
                    onClick={() => void handleInstanceAction(inst.instanceId, "start")}
                  >
                    启动
                  </button>
                  <button
                    type="button"
                    className={styles.btn}
                    disabled={busy}
                    onClick={() => void handleInstanceAction(inst.instanceId, "stop")}
                  >
                    优雅停止
                  </button>
                  <button
                    type="button"
                    className={styles.btn}
                    disabled={busy}
                    onClick={() => void handleInstanceAction(inst.instanceId, "health")}
                  >
                    健康检查
                  </button>
                  <button
                    type="button"
                    className={styles.btn}
                    disabled={busy}
                    onClick={() => void handleInstanceAction(inst.instanceId, "logs")}
                  >
                    查看日志
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className={styles.card}>
        <div className={styles.head}>
          <h3 className={styles.title}>最近日志</h3>
        </div>
        <pre className={styles.log}>
          {selectedLogs.length > 0
            ? selectedLogs.join("\n")
            : (state?.logs ?? []).length > 0
              ? state!.logs.map((l) => `[${l.at.slice(11, 19)}] [${l.instanceId}] ${l.line}`).join("\n")
              : "暂无日志输出。"}
        </pre>
      </div>
    </div>
  );
}
