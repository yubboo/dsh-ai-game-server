import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import type {
  AuditEvent,
  ControlTask,
  LogEntry,
  MinecraftCoreInfo,
  MinecraftInstanceSummary,
  NodeRecord,
  ToolExecutionResponse,
} from "@dsh-ai-game-server/contracts-core";

interface McpConfigReply {
  mcpUrl: string;
  transport: string;
  authHeader: string;
  dshPatchYaml: string;
}

const statusText: Record<string, string> = {
  "pending-approval": "等待审批",
  queued: "排队中",
  running: "执行中",
  succeeded: "已完成",
  failed: "失败",
  rejected: "已拒绝",
  cancelled: "已取消",
  "timed-out": "已超时",
};

const categoryLabel: Record<string, string> = {
  vanilla: "原版端",
  plugin: "插件端",
  modded: "模组端",
  hybrid: "混合端",
  proxy: "群组端",
};

export function App() {
  const [token, setToken] = useState(() => localStorage.getItem("dsh-game-token") ?? "");
  const [tokenInput, setTokenInput] = useState(token);
  const [nodes, setNodes] = useState<NodeRecord[]>([]);
  const [tasks, setTasks] = useState<ControlTask[]>([]);
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [cores, setCores] = useState<MinecraftCoreInfo[]>([]);
  const [instances, setInstances] = useState<MinecraftInstanceSummary[]>([]);
  const [mcpConfig, setMcpConfig] = useState<McpConfigReply | null>(null);

  const [selectedNode, setSelectedNode] = useState("");
  const [selectedCore, setSelectedCore] = useState("paper");
  const [version, setVersion] = useState("1.21.4");
  const [instanceId, setInstanceId] = useState("survival-main");
  const [port, setPort] = useState(25565);
  const [ramMb, setRamMb] = useState(4096);
  const [eulaAccepted, setEulaAccepted] = useState(false);

  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const api = useCallback(
    async <T,>(path: string, init?: RequestInit): Promise<T> => {
      const response = await fetch(path, {
        ...init,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          ...init?.headers,
        },
      });
      const data = (await response.json()) as T & { error?: string };
      if (!response.ok) throw new Error(data.error ?? `请求失败（HTTP ${response.status}）`);
      return data;
    },
    [token],
  );

  const refreshAll = useCallback(async () => {
    if (!token) return;
    try {
      const [nodeData, taskData, eventData, logData, mcpData] = await Promise.all([
        api<{ nodes: NodeRecord[] }>("/api/nodes"),
        api<{ tasks: ControlTask[] }>("/api/tasks"),
        api<{ events: AuditEvent[] }>("/api/events"),
        api<{ logs: LogEntry[] }>("/api/logs?limit=120"),
        api<McpConfigReply>("/api/mcp/config"),
      ]);
      setNodes(nodeData.nodes);
      setTasks(taskData.tasks);
      setEvents(eventData.events);
      setLogs(logData.logs);
      setMcpConfig(mcpData);
      setError("");
      if (!selectedNode && nodeData.nodes.length > 0) {
        const online = nodeData.nodes.find((n) => n.online) ?? nodeData.nodes[0];
        if (online) setSelectedNode(online.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [api, selectedNode, token]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  // Live SSE subscription for nodes, tasks, audit events, and logs.
  useEffect(() => {
    if (!token) return;
    const stream = new EventSource(`/api/events/stream?token=${encodeURIComponent(token)}`);
    stream.addEventListener("node.updated", (e) => {
      const node = JSON.parse((e as MessageEvent).data) as NodeRecord;
      setNodes((prev) => {
        const idx = prev.findIndex((n) => n.id === node.id);
        if (idx < 0) return [...prev, node];
        const next = prev.slice();
        next[idx] = node;
        return next;
      });
    });
    stream.addEventListener("task.updated", (e) => {
      const task = JSON.parse((e as MessageEvent).data) as ControlTask;
      setTasks((prev) => {
        const idx = prev.findIndex((t) => t.id === task.id);
        if (idx < 0) return [task, ...prev];
        const next = prev.slice();
        next[idx] = task;
        return next;
      });
    });
    stream.addEventListener("audit.created", (e) => {
      const evt = JSON.parse((e as MessageEvent).data) as AuditEvent;
      setEvents((prev) => [evt, ...prev].slice(0, 300));
    });
    stream.addEventListener("log.appended", (e) => {
      const log = JSON.parse((e as MessageEvent).data) as LogEntry;
      setLogs((prev) => [...prev, log].slice(-300));
    });
    return () => {
      stream.close();
    };
  }, [token]);

  const executeTool = useCallback(
    async (toolName: string, input: Record<string, unknown> = {}) => {
      if (!selectedNode) {
        setError("请先等待或选择一个在线 Daemon 节点");
        return null;
      }
      setBusy(true);
      setError("");
      setNotice("");
      try {
        const res = await api<ToolExecutionResponse>("/api/tools/execute", {
          method: "POST",
          body: JSON.stringify({ nodeId: selectedNode, toolName, input }),
        });
        if (res.approvalRequired) {
          setNotice(`变更任务 ${toolName} 已提交，请在下方审批队列中批准执行。`);
        } else if (res.task.status === "succeeded") {
          setNotice(`${toolName} 执行成功。`);
        } else if (res.task.error) {
          setError(res.task.error);
        }
        return res;
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
        return null;
      } finally {
        setBusy(false);
      }
    },
    [api, selectedNode],
  );

  const loadMinecraftState = useCallback(async () => {
    if (!selectedNode) return;
    const [coreRes, instRes] = await Promise.all([
      executeTool("minecraft.cores.list", { includePlanned: true }),
      executeTool("minecraft.instances.list", {}),
    ]);
    if (coreRes?.task.status === "succeeded" && Array.isArray(coreRes.task.result)) {
      setCores(coreRes.task.result as MinecraftCoreInfo[]);
    }
    if (instRes?.task.status === "succeeded" && Array.isArray(instRes.task.result)) {
      setInstances(instRes.task.result as MinecraftInstanceSummary[]);
    }
  }, [executeTool, selectedNode]);

  const pendingApprovals = useMemo(
    () => tasks.filter((task) => task.status === "pending-approval"),
    [tasks],
  );

  const handleSaveToken = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = tokenInput.trim();
    localStorage.setItem("dsh-game-token", cleaned);
    setToken(cleaned);
  };

  const handleCreateInstance = async (event: FormEvent) => {
    event.preventDefault();
    if (!eulaAccepted) {
      setError("创建 Minecraft 实例前必须先明确勾选同意 Mojang EULA");
      return;
    }
    await executeTool("minecraft.instance.create", {
      instanceId: instanceId.trim(),
      core: selectedCore,
      minecraftVersion: version.trim(),
      port,
      minRamMb: Math.min(1024, ramMb),
      maxRamMb: ramMb,
      eulaAccepted: true,
    });
  };

  const handleTaskAction = async (taskId: string, action: "approve" | "reject" | "cancel") => {
    try {
      await api(`/api/tasks/${taskId}/${action}`, { method: "POST" });
      setNotice(`任务已执行 ${action} 操作。`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(`已复制 ${label} 到剪贴板`);
    } catch {
      setError("浏览器拒绝访问剪贴板，请手动复制");
    }
  };

  return (
    <div className="shell">
      <header className="topbar">
        <div>
          <h1>DSH AI 游戏服务器控制中心</h1>
          <p className="muted">本地 SQLite 持久化 · Cordis 插件化 Daemon · 标准 MCP 对接外部官方 DSH（大肥鱼）</p>
        </div>
        <form className="token-form" onSubmit={handleSaveToken}>
          <input
            type="password"
            placeholder="粘贴控制中心 Bearer 令牌"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
          />
          <button type="submit">连接</button>
        </form>
      </header>

      {error && <div className="banner error">{error}</div>}
      {notice && <div className="banner ok">{notice}</div>}

      <main className="grid">
        <section className="card">
          <div className="card-head">
            <h2>节点与已加载能力</h2>
            <button type="button" onClick={() => void refreshAll()} disabled={!token}>刷新</button>
          </div>
          {nodes.length === 0 ? (
            <p className="muted">暂无已注册节点，请确认本机 Daemon 已启动。</p>
          ) : (
            <ul className="list">
              {nodes.map((node) => (
                <li
                  key={node.id}
                  className={node.id === selectedNode ? "list-item active" : "list-item"}
                  onClick={() => setSelectedNode(node.id)}
                >
                  <div>
                    <strong>{node.name}</strong>
                    <span className={node.online ? "badge ok" : "badge off"}>
                      {node.online ? "在线" : "离线"}
                    </span>
                  </div>
                  <div className="muted small">
                    {node.platform} · 已注册 {node.tools.length} 个受控工具 · ID: {node.id.slice(0, 8)}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Minecraft 多核心运维</h2>
            <button type="button" onClick={() => void loadMinecraftState()} disabled={!selectedNode || busy}>
              拉取核心与本地实例
            </button>
          </div>

          {cores.length > 0 && (
            <div className="core-grid">
              {cores.map((core) => (
                <div key={core.id} className={core.implemented ? "core-chip ready" : "core-chip planned"}>
                  <span>{core.name}</span>
                  <small>{categoryLabel[core.category] ?? core.category} · {core.implemented ? "已接入，待实测" : "计划中"}</small>
                </div>
              ))}
            </div>
          )}

          <form className="form" onSubmit={handleCreateInstance}>
            <div className="row">
              <label>
                核心
                <select value={selectedCore} onChange={(e) => setSelectedCore(e.target.value)}>
                  {cores.filter((core) => core.implemented).length === 0 && <option value="paper">Paper</option>}
                  {cores.filter((core) => core.implemented).map((core) => (
                    <option key={core.id} value={core.id}>
                      {core.name}（{categoryLabel[core.category] ?? core.category} · 已接入，待实测）
                    </option>
                  ))}
                </select>
              </label>
              <label>
                实例 ID
                <input value={instanceId} onChange={(e) => setInstanceId(e.target.value)} required />
              </label>
              <label>
                MC 版本
                <input value={version} onChange={(e) => setVersion(e.target.value)} required />
              </label>
            </div>
            <div className="row">
              <label>
                端口
                <input type="number" value={port} onChange={(e) => setPort(Number(e.target.value))} min={1024} max={65535} />
              </label>
              <label>
                最大内存 (MB)
                <input type="number" value={ramMb} onChange={(e) => setRamMb(Number(e.target.value))} min={1024} step={512} />
              </label>
            </div>
            <label className="checkbox">
              <input type="checkbox" checked={eulaAccepted} onChange={(e) => setEulaAccepted(e.target.checked)} />
              <span>
                我已阅读并同意{" "}
                <a href="https://aka.ms/MinecraftEULA" target="_blank" rel="noreferrer">
                  Minecraft EULA
                </a>
                （不会默认勾选）
              </span>
            </label>
            <div className="actions">
              <button
                type="button"
                disabled={!selectedNode || busy}
                onClick={() => void executeTool("minecraft.environment.check", { core: selectedCore, minecraftVersion: version })}
              >
                检测 Java 环境
              </button>
              <button type="submit" disabled={!selectedNode || busy}>
                提交创建任务（需审批）
              </button>
            </div>
          </form>

          {instances.length > 0 && (
            <ul className="list">
              {instances.map((inst) => (
                <li key={inst.instanceId} className="list-item">
                  <div>
                    <strong>{inst.instanceId}</strong> ({inst.core} / {inst.minecraftVersion})
                    <span className="badge">{inst.state}</span>
                  </div>
                  <div className="actions">
                    <button type="button" onClick={() => void executeTool("minecraft.instance.start", { instanceId: inst.instanceId })}>启动</button>
                    <button type="button" onClick={() => void executeTool("minecraft.instance.stop", { instanceId: inst.instanceId })}>优雅停服</button>
                    <button type="button" onClick={() => void executeTool("minecraft.instance.health", { instanceId: inst.instanceId })}>健康检查</button>
                    <button type="button" onClick={() => void executeTool("minecraft.logs.tail", { instanceId: inst.instanceId, lines: 80 })}>查日志</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <h2>审批队列与任务追踪（待审批 {pendingApprovals.length}）</h2>
          </div>
          <ul className="list">
            {tasks.slice(0, 20).map((task) => (
              <li key={task.id} className="list-item">
                <div>
                  <strong>{task.toolName}</strong>
                  <span className="badge">{statusText[task.status] ?? task.status}</span>
                  <span className="muted small">来源：{task.source} · 风险：{task.riskLevel}</span>
                </div>
                {task.error && <div className="error-text small">{task.error}</div>}
                {task.status === "pending-approval" && (
                  <div className="actions">
                    <button type="button" onClick={() => void handleTaskAction(task.id, "approve")}>批准执行</button>
                    <button type="button" onClick={() => void handleTaskAction(task.id, "reject")}>拒绝</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="card">
          <div className="card-head">
            <h2>接入外部官方 DSH（大肥鱼）/ MCP</h2>
            {mcpConfig && (
              <button type="button" onClick={() => void copyText(mcpConfig.dshPatchYaml, "DSH cordis.patch.yml")}>
                复制 Patch
              </button>
            )}
          </div>
          <p className="muted small">
            官方 DSH（本机、1Panel 或宝塔一键部署）可独立升级。将以下补丁加入 DSH Profile 即可通过标准 MCP 调用全部游戏工具。
          </p>
          {mcpConfig ? (
            <pre className="code">{mcpConfig.dshPatchYaml}</pre>
          ) : (
            <p className="muted">输入令牌连接后显示接入配置。</p>
          )}
        </section>

        <section className="card wide">
          <div className="card-head">
            <h2>实时运维日志与审计追踪</h2>
          </div>
          <div className="split">
            <div>
              <h3>审计事件</h3>
              <ul className="list compact">
                {events.slice(0, 25).map((evt) => (
                  <li key={evt.id} className="small">
                    <span className="muted">{evt.at.slice(11, 19)}</span> [{evt.kind}] {evt.message}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3>服务端实时日志</h3>
              <pre className="code logbox">
                {logs.length === 0
                  ? "暂无服务端日志输出。"
                  : logs.slice(-80).map((l) => `[${l.at.slice(11, 19)}] [${l.instanceId ?? l.source}] ${l.line}`).join("\n")}
              </pre>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
