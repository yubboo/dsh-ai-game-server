import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import type { InstanceInfo, StateReply } from "../contract/types.js";
import { usePluginUpdateStatus } from "../updates/use-plugin-update.js";
import styles from "./GameServerPanel.module.css";

const CATEGORY_ZH: Record<string, string> = {
  vanilla: "原版端",
  plugin: "插件端",
  modded: "模组端",
  hybrid: "混合端",
  proxy: "群组端",
};

const STATE_ZH: Record<string, string> = {
  running: "运行中",
  stopped: "已停止",
  starting: "启动中",
  stopping: "停止中",
  created: "已创建",
  error: "异常",
  failed: "失败",
};

interface GameServerPanelProps {
  environmentCheckRequestId?: number;
}

export function GameServerPanel({ environmentCheckRequestId }: GameServerPanelProps = {}) {
  const [state, setState] = useState<StateReply | null>(null);
  const [selectedInstanceId, setSelectedInstanceId] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [logLevelFilter, setLogLevelFilter] = useState("all");

  const [instanceId, setInstanceId] = useState("survival-main");
  const [core, setCore] = useState("paper");
  const [version, setVersion] = useState("1.21.4");
  const [port, setPort] = useState(25565);
  const [maxRamMb, setMaxRamMb] = useState(4096);
  const [eulaAccepted, setEulaAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [selectedLogs, setSelectedLogs] = useState<string[] | null>(null);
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

  useEffect(() => {
    if (environmentCheckRequestId !== undefined) void handleCheckEnv();
  }, [environmentCheckRequestId]);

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
    if (res) {
      setSelectedInstanceId(instanceId.trim());
      setNotice(`实例 ${instanceId} 创建成功！`);
    }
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

  const instances = state?.instances ?? [];
  const focused: InstanceInfo | null = useMemo(() => {
    return instances.find((item) => item.instanceId === selectedInstanceId) ?? instances[0] ?? null;
  }, [instances, selectedInstanceId]);

  const filteredInstances = useMemo(() => {
    if (categoryFilter === "all") return instances;
    return instances.filter((item) => item.category === categoryFilter);
  }, [categoryFilter, instances]);

  const runningCount = instances.filter((item) => item.state === "running").length;
  const connectionLabel = error ? "连接失败" : state ? "已同步" : "连接中";

  const renderedLogText = useMemo(() => {
    if (selectedLogs !== null) {
      return selectedLogs.length > 0 ? selectedLogs.join("\n") : "该实例暂无日志输出。";
    }
    const rows = (state?.logs ?? []).filter((row) =>
      logLevelFilter === "all" ? true : row.level.toLowerCase() === logLevelFilter,
    );
    if (rows.length === 0) return "暂无匹配日志输出。";
    return rows.map((row) => `[${row.at.slice(11, 19)}] [${row.level.toUpperCase()}] [${row.instanceId}] ${row.line}`).join("\n");
  }, [logLevelFilter, selectedLogs, state?.logs]);

  return (
    <div className={styles.wrap}>
      <section className={styles.statusBar} aria-label="控制台状态">
        <div className={styles.statusMeta}>
          <span className={`${styles.connection} ${error ? styles.connectionError : state ? styles.connectionReady : ""}`}>
            <span className={styles.dot} aria-hidden="true" />
            {connectionLabel}
          </span>
          <span>
            目录 <code className={`${styles.dirCode} ${styles.mono}`}>{state?.instancesDir ?? (error ? "暂不可用" : "读取中…")}</code>
          </span>
          {state?.pluginVersion ? <span className={`${styles.versionPill} ${styles.mono}`}>v{state.pluginVersion}</span> : null}
        </div>
        <div className={styles.row}>
          <button type="button" className={styles.btn} onClick={() => void checkUpdate(true)} disabled={checkingUpdate}>
            {checkingUpdate ? "检查中…" : "检查更新"}
          </button>
          <button type="button" className={styles.btn} onClick={() => void loadState()} disabled={busy}>
            刷新状态
          </button>
        </div>
      </section>

      {updateStatus?.updateAvailable && updateStatus.latestVersion ? (
        <div className={`${styles.banner} ${styles.bannerOk}`}>
          <span>
            发现新版本 <strong>v{updateStatus.latestVersion}</strong>（当前 v{updateStatus.currentVersion}）·{" "}
            <a href={updateStatus.releaseUrl} target="_blank" rel="noreferrer">
              查看 GitHub 更新
            </a>
          </span>
        </div>
      ) : null}

      {error ? (
        <div className={`${styles.banner} ${styles.bannerErr}`} role="alert">
          <span>{error}</span>
          <button type="button" className={styles.btn} onClick={() => void loadState()} disabled={busy}>
            重试
          </button>
        </div>
      ) : null}
      {notice ? (
        <div className={`${styles.banner} ${styles.bannerOk}`} role="status">
          <span>{notice}</span>
        </div>
      ) : null}

      <section className={`${styles.bentoGrid} ${styles.bentoHero}`}>
        <div className={`${styles.card} ${styles.heroPrimary}`}>
          <div className={styles.cardHead}>
            <div>
              <h3 className={`${styles.focusTitle} ${focused ? styles.mono : ""}`}>
                {focused ? focused.instanceId : "等待创建首个实例"}
              </h3>
              <p className={`${styles.cardDesc} ${styles.mono}`}>
                {focused
                  ? `${focused.core} ${focused.minecraftVersion} · ${CATEGORY_ZH[focused.category] ?? focused.category} · 端口 :${focused.port} · Java ${focused.minimumJava}+`
                  : "右侧支持 Paper / Vanilla 快速建服，自动校验 SHA-256 与 Mojang EULA"}
              </p>
            </div>
            {focused ? (
              <div className={styles.row}>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnPrimary}`}
                  disabled={busy}
                  onClick={() => void handleInstanceAction(focused.instanceId, focused.state === "running" ? "stop" : "start")}
                >
                  {focused.state === "running" ? "优雅停止" : "启动实例"}
                </button>
                <button
                  type="button"
                  className={styles.btn}
                  disabled={busy}
                  onClick={() => void handleInstanceAction(focused.instanceId, "health")}
                >
                  健康检查
                </button>
                <button
                  type="button"
                  className={styles.btn}
                  disabled={busy}
                  onClick={() => void handleInstanceAction(focused.instanceId, "logs")}
                >
                  拉取日志
                </button>
              </div>
            ) : null}
          </div>

          <div className={styles.kpiGrid}>
            <div>
              <div className={styles.kpiLabel}>运行中 / 托管总数</div>
              <div className={`${styles.kpiValue} ${styles.mono}`}>
                {runningCount} / {instances.length}
              </div>
            </div>
            <div>
              <div className={styles.kpiLabel}>焦点状态</div>
              <div className={`${styles.kpiValue} ${focused?.state === "running" ? styles.kpiOk : ""}`}>
                {focused ? (STATE_ZH[focused.state] ?? focused.state) : "空闲"}
              </div>
            </div>
            <div>
              <div className={styles.kpiLabel}>完整性校验</div>
              <div className={`${styles.kpiValue} ${styles.kpiOk}`}>SHA-256 + EULA</div>
            </div>
          </div>
        </div>

        <div className={`${styles.card} ${styles.heroSecondary}`} aria-labelledby="server-cores-title">
          <div className={styles.cardHead}>
            <div>
              <h3 id="server-cores-title" className={styles.cardTitle}>
                Minecraft 五大类核心
              </h3>
              <p className={styles.cardDesc}>按玩法选择核心；标注「待实测」的类型尚未在真实服务端验证。</p>
            </div>
          </div>
          <div className={styles.coreGrid}>
            {(state?.cores ?? []).map((item) => (
              <div key={item.id} className={`${styles.coreChip} ${item.implemented ? styles.coreChipReady : ""}`}>
                <span className={styles.coreName}>{item.name}</span>
                <span className={styles.coreSub}>
                  {CATEGORY_ZH[item.category] ?? item.category} · {item.implemented ? "已接入 · 待实测" : "计划中"}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className={`${styles.bentoGrid} ${styles.workSplit}`}>
        <div className={styles.workLeft}>
          <section id="managed-instances" className={styles.card} aria-labelledby="instances-title">
            <div className={styles.cardHead}>
              <div>
                <h3 id="instances-title" className={styles.cardTitle}>
                  托管实例矩阵
                </h3>
                <p className={styles.cardDesc}>点击实例卡片切换顶部焦点，或直接启停与查日志。</p>
              </div>
              <div className={styles.pills}>
                {(["all", "plugin", "vanilla", "modded", "hybrid", "proxy"] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`${styles.pill} ${categoryFilter === cat ? styles.pillActive : ""}`}
                    onClick={() => setCategoryFilter(cat)}
                  >
                    {cat === "all" ? "全部" : CATEGORY_ZH[cat]}
                  </button>
                ))}
              </div>
            </div>

            {!state && !error ? (
              <div className={styles.empty}>正在读取实例列表…</div>
            ) : !state ? (
              <div className={styles.empty}>无法读取实例列表，请检查连接后重试。</div>
            ) : filteredInstances.length === 0 ? (
              <div className={styles.empty}>当前分类下暂无托管实例，可在右侧表单快速创建。</div>
            ) : (
              <div className={styles.instanceMatrix}>
                {filteredInstances.map((inst) => {
                  const running = inst.state === "running";
                  const selected = focused?.instanceId === inst.instanceId;
                  return (
                    <article
                      key={inst.instanceId}
                      className={`${styles.instanceCard} ${selected ? styles.instanceCardSelected : ""}`}
                      onClick={() => setSelectedInstanceId(inst.instanceId)}
                    >
                      <div className={styles.instanceTop}>
                        <div style={{ minWidth: 0 }}>
                          <div className={`${styles.instanceName} ${styles.mono}`}>{inst.instanceId}</div>
                          <div className={`${styles.instanceMeta} ${styles.mono}`}>
                            {inst.core} {inst.minecraftVersion} · Java {inst.minimumJava}+
                          </div>
                        </div>
                        <span className={`${styles.portBadge} ${styles.mono}`}>:{inst.port}</span>
                      </div>

                      <div className={styles.cardHead} style={{ alignItems: "center" }}>
                        <span
                          className={`${styles.stateTag} ${
                            running ? styles.stateRunning : inst.state === "error" || inst.state === "failed" ? styles.stateError : ""
                          }`}
                        >
                          <span className={`${styles.dot} ${running ? styles.dotOk : ""}`} />
                          {STATE_ZH[inst.state] ?? inst.state}
                        </span>
                        <div className={styles.row}>
                          <button
                            type="button"
                            className={styles.btn}
                            disabled={busy}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleInstanceAction(inst.instanceId, running ? "stop" : "start");
                            }}
                          >
                            {running ? "停止" : "启动"}
                          </button>
                          <button
                            type="button"
                            className={styles.btn}
                            disabled={busy}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleInstanceAction(inst.instanceId, "logs");
                            }}
                          >
                            日志
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <section id="server-logs" className={styles.card} aria-labelledby="logs-title">
            <div className={styles.cardHead}>
              <div>
                <h3 id="logs-title" className={styles.cardTitle}>
                  实时控制台日志
                </h3>
                <p className={styles.cardDesc}>
                  {selectedLogs !== null ? "当前展示单实例拉取快照" : "实时聚合实例输出与管理操作记录"}
                </p>
              </div>
              <div className={styles.row}>
                {selectedLogs !== null ? (
                  <button type="button" className={styles.btn} onClick={() => setSelectedLogs(null)}>
                    切回聚合日志
                  </button>
                ) : (
                  <div className={styles.pills}>
                    {(["all", "info", "warn", "error"] as const).map((lv) => (
                      <button
                        key={lv}
                        type="button"
                        className={`${styles.pill} ${logLevelFilter === lv ? styles.pillActive : ""} ${styles.mono}`}
                        onClick={() => setLogLevelFilter(lv)}
                      >
                        {lv.toUpperCase()}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <pre className={`${styles.terminal} ${styles.mono}`}>{renderedLogText}</pre>
          </section>
        </div>

        <section id="create-instance" className={`${styles.card} ${styles.workRight}`} aria-labelledby="create-title">
          <div className={styles.cardHead}>
            <div>
              <h3 id="create-title" className={styles.cardTitle}>
                快速创建本地实例
              </h3>
              <p className={styles.cardDesc}>下载前校验文件完整性；创建前须显式勾选同意 Mojang EULA。</p>
            </div>
            <button type="button" className={styles.btn} onClick={() => void handleCheckEnv()} disabled={busy}>
              检测 Java 环境
            </button>
          </div>

          <form className={styles.form} onSubmit={handleCreate}>
            <div className={styles.formGrid}>
              <label className={styles.field} htmlFor="instance-id">
                <span className={styles.fieldLabel}>实例 ID</span>
                <input
                  id="instance-id"
                  className={`${styles.input} ${styles.mono}`}
                  value={instanceId}
                  onChange={(e) => setInstanceId(e.target.value)}
                  placeholder="例如 survival-main"
                  required
                />
              </label>

              <label className={styles.field} htmlFor="server-core">
                <span className={styles.fieldLabel}>服务端核心</span>
                <select id="server-core" className={styles.input} value={core} onChange={(e) => setCore(e.target.value)}>
                  {(state?.cores ?? []).filter((item) => item.implemented).length === 0 && <option value="paper">Paper</option>}
                  {(state?.cores ?? [])
                    .filter((item) => item.implemented)
                    .map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}（{CATEGORY_ZH[item.category] ?? item.category} · 待实测）
                      </option>
                    ))}
                </select>
              </label>

              <label className={styles.field} htmlFor="minecraft-version">
                <span className={styles.fieldLabel}>Minecraft 版本</span>
                <input
                  id="minecraft-version"
                  className={`${styles.input} ${styles.mono}`}
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  placeholder="例如 1.21.4"
                  required
                />
              </label>

              <label className={styles.field} htmlFor="server-port">
                <span className={styles.fieldLabel}>服务端口</span>
                <input
                  id="server-port"
                  className={`${styles.input} ${styles.mono}`}
                  type="number"
                  min={1}
                  max={65535}
                  value={port}
                  onChange={(e) => setPort(Number(e.target.value) || 25565)}
                />
              </label>

              <label className={`${styles.field} ${styles.fieldFull}`} htmlFor="server-memory">
                <span className={styles.fieldLabel}>最大内存配额 (MB)</span>
                <input
                  id="server-memory"
                  className={`${styles.input} ${styles.mono}`}
                  type="number"
                  min={1024}
                  step={512}
                  value={maxRamMb}
                  onChange={(e) => setMaxRamMb(Number(e.target.value) || 4096)}
                />
              </label>
            </div>

            <label className={styles.eulaLabel}>
              <input type="checkbox" checked={eulaAccepted} onChange={(e) => setEulaAccepted(e.target.checked)} />
              <span>
                我已阅读并明确同意{" "}
                <a href="https://aka.ms/MinecraftEULA" target="_blank" rel="noreferrer">
                  Mojang EULA
                </a>
                （不会默认勾选）
              </span>
            </label>

            <div className={styles.formFooter}>
              <span className={styles.cardDesc} style={{ margin: 0 }}>
                文件将保存在本地托管目录中
              </span>
              <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy || !eulaAccepted}>
                {busy ? "正在创建…" : "创建并校验文件"}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
