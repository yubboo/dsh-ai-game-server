import { useCallback, useEffect, useMemo, useState } from "react";
import type { AuditEvent, ControlTask, NodeRecord, ToolName } from "@ai-game-server/contracts-core";

interface ToolReply { task: ControlTask; approvalRequired: boolean }
interface PaperInstance {
  instanceId: string;
  minecraftVersion: string;
  port: number;
  state: string;
  minimumJava: number;
}
interface ChatMessage { role: "user" | "assistant"; text: string }

const statusText: Record<string, string> = {
  "pending-approval": "等待审批",
  queued: "排队中",
  running: "执行中",
  succeeded: "已完成",
  failed: "失败",
  rejected: "已拒绝",
};

export function App() {
  const [token, setToken] = useState(() => localStorage.getItem("ai-game-token") ?? "");
  const [tokenInput, setTokenInput] = useState(token);
  const [nodes, setNodes] = useState<NodeRecord[]>([]);
  const [tasks, setTasks] = useState<ControlTask[]>([]);
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [instances, setInstances] = useState<PaperInstance[]>([]);
  const [selectedNode, setSelectedNode] = useState("");
  const [version, setVersion] = useState("26.3");
  const [instanceId, setInstanceId] = useState("friends-survival");
  const [port, setPort] = useState(25565);
  const [ramMb, setRamMb] = useState(4096);
  const [eulaAccepted, setEulaAccepted] = useState(false);
  const [notice, setNotice] = useState("连接到本机控制中心后开始。");
  const [error, setError] = useState("");
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatSessionId, setChatSessionId] = useState(() => localStorage.getItem("ai-game-dsh-session") ?? "");
  const [dshStatus, setDshStatus] = useState<{ available: boolean; started: boolean; profile: string; runtimeVersion: string } | null>(null);

  const api = useCallback(async <T,>(path: string, init?: RequestInit): Promise<T> => {
    const response = await fetch(path, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
        ...init?.headers,
      },
    });
    const data = await response.json() as T & { error?: string };
    if (!response.ok) throw new Error(data.error ?? "请求失败");
    return data;
  }, [token]);

  const refresh = useCallback(async () => {
    if (!token) return;
    try {
      const [nodeData, taskData, eventData, aiData] = await Promise.all([
        api<{ nodes: NodeRecord[] }>("/api/nodes"),
        api<{ tasks: ControlTask[] }>("/api/tasks"),
        api<{ events: AuditEvent[] }>("/api/events"),
        api<typeof dshStatus>("/api/ai/status"),
      ]);
      setNodes(nodeData.nodes);
      setTasks(taskData.tasks);
      setEvents(eventData.events);
      const latestInstanceList = taskData.tasks.find((task) =>
        task.toolName === "paper.instances.list" && task.status === "succeeded" && Array.isArray(task.result),
      );
      if (latestInstanceList && Array.isArray(latestInstanceList.result)) {
        setInstances(latestInstanceList.result as PaperInstance[]);
      }
      setDshStatus(aiData);
      const preferred = nodeData.nodes.find((node) => node.online)?.id ?? nodeData.nodes[0]?.id ?? "";
      setSelectedNode((current) => current || preferred);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  }, [api, token]);

  useEffect(() => {
    if (!token) return;
    void refresh();
    const timer = setInterval(() => { void refresh(); }, 2500);
    return () => clearInterval(timer);
  }, [token, refresh]);

  const onlineNodes = useMemo(() => nodes.filter((node) => node.online), [nodes]);

  async function saveToken(event: React.FormEvent) {
    event.preventDefault();
    const next = tokenInput.trim();
    localStorage.setItem("ai-game-token", next);
    setToken(next);
    setNotice("已保存项目访问令牌。");
  }

  async function submitTool(toolName: ToolName, input: unknown) {
    if (!selectedNode) {
      setError("请先启动并选择一个在线 Daemon 节点。");
      return;
    }
    try {
      const response = await api<ToolReply>("/api/tools/execute", {
        method: "POST",
        body: JSON.stringify({ nodeId: selectedNode, toolName, input }),
      });
      setNotice(response.approvalRequired
        ? "任务已记录，等待你在下方审批。"
        : "任务已发送到 Daemon。");
      setError("");
      await refresh();
      if (toolName === "paper.instances.list") {
        window.setTimeout(() => {
          void refresh().then(async () => {
            const refreshed = await api<{ tasks: ControlTask[] }>("/api/tasks");
            const latest = refreshed.tasks.find((task) => task.id === response.task.id);
            if (latest?.status === "succeeded" && Array.isArray(latest.result)) setInstances(latest.result as PaperInstance[]);
          });
        }, 500);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  }

  async function approve(taskId: string, action: "approve" | "reject") {
    try {
      await api("/api/tasks/" + taskId + "/" + action, { method: "POST", body: "{}" });
      setNotice(action === "approve" ? "已批准任务。" : "已拒绝任务。");
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  }

  async function checkEnvironment() {
    await submitTool("paper.environment.check", { minecraftVersion: version });
  }

  async function createInstance() {
    if (!eulaAccepted) {
      setError("创建 Paper 实例前，请先阅读并勾选 Mojang EULA 确认。");
      return;
    }
    await submitTool("paper.instance.create", {
      instanceId,
      minecraftVersion: version,
      port,
      minRamMb: Math.min(2048, ramMb),
      maxRamMb: ramMb,
      eulaAccepted: true,
    });
  }

  async function sendChat(event: React.FormEvent) {
    event.preventDefault();
    const message = chatInput.trim();
    if (!message || chatBusy) return;
    setChatMessages((current) => [...current, { role: "user", text: message }]);
    setChatInput("");
    setChatBusy(true);
    setError("");
    try {
      const response = await api<{ sessionId: string; response: string }>("/api/ai/chat", {
        method: "POST",
        body: JSON.stringify({ message, ...(chatSessionId ? { sessionId: chatSessionId } : {}) }),
      });
      setChatSessionId(response.sessionId);
      localStorage.setItem("ai-game-dsh-session", response.sessionId);
      setChatMessages((current) => [...current, { role: "assistant", text: response.response || "DSH 没有返回文本。" }]);
    } catch (reason) {
      setChatMessages((current) => [...current, { role: "assistant", text: "对话暂不可用：" + (reason instanceof Error ? reason.message : String(reason)) }]);
    } finally {
      setChatBusy(false);
    }
  }

  if (!token) {
    return (
      <main className="login-shell">
        <div className="login-card">
          <div className="brand-mark">GS</div>
          <p className="eyebrow">AI GAME SERVER</p>
          <h1>连接你的控制中心</h1>
          <p className="muted">令牌只保存在当前浏览器。首次启动时可在控制中心终端查看本地访问令牌。</p>
          <form onSubmit={saveToken}>
            <label htmlFor="token">项目访问令牌</label>
            <input id="token" type="password" autoComplete="current-password" value={tokenInput} onChange={(event) => setTokenInput(event.target.value)} />
            <button className="primary full" type="submit">连接</button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-lockup">
          <div className="brand-mark">GS</div>
          <div><strong>AI Game Server</strong><span>本地控制中心 · Paper 首阶段</span></div>
        </div>
        <div className="topbar-actions">
          <span className="secure-badge"><i />令牌保护</span>
          <button className="quiet-button" onClick={() => { localStorage.removeItem("ai-game-token"); setToken(""); }}>断开</button>
        </div>
      </header>

      <section className="hero">
        <div>
          <p className="eyebrow">控制面板 / OVERVIEW</p>
          <h1>让服务器运维从这里开始。</h1>
          <p className="muted">手动操作与 AI 共享同一组受控工具，所有变更都先经过审批。</p>
        </div>
        <div className="hero-stats">
          <div><span>在线节点</span><strong>{onlineNodes.length}<small> / {nodes.length}</small></strong></div>
          <div><span>待你审批</span><strong>{tasks.filter((task) => task.status === "pending-approval").length}</strong></div>
        </div>
      </section>

      {error && <div className="banner error-banner">{error}</div>}
      {notice && <div className="banner notice-banner">{notice}</div>}

      <div className="dashboard-grid">
        <section className="panel node-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">EXECUTION</p><h2>执行节点</h2></div>
            <button className="quiet-button" onClick={() => void refresh()}>刷新</button>
          </div>
          {nodes.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">⌁</div>
              <strong>还没有连接节点</strong>
              <p>启动本机 Daemon 后，它会主动注册到控制中心。</p>
            </div>
          ) : (
            <div className="node-list">
              {nodes.map((node) => (
                <button className={"node-card " + (selectedNode === node.id ? "selected" : "")} key={node.id} onClick={() => setSelectedNode(node.id)}>
                  <span className={"status-dot " + (node.online ? "online" : "")} />
                  <span className="node-info"><strong>{node.name}</strong><small>{node.platform} · {node.version}</small></span>
                  <span className="node-status">{node.online ? "在线" : "离线"}</span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="panel paper-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">MINECRAFT · PAPER</p><h2>创建 Paper 实例</h2></div>
            <span className="step-chip">01 / SERVER</span>
          </div>
          <div className="field-grid">
            <label>实例名称<input value={instanceId} onChange={(event) => setInstanceId(event.target.value)} maxLength={48} /></label>
            <label>Minecraft 版本<input value={version} onChange={(event) => setVersion(event.target.value)} /></label>
            <label>游戏端口<input type="number" min={1024} max={65535} value={port} onChange={(event) => setPort(Number(event.target.value))} /></label>
            <label>最大内存（MB）<input type="number" min={1024} max={131072} step={512} value={ramMb} onChange={(event) => setRamMb(Number(event.target.value))} /></label>
          </div>
          <div className="eula-box">
            <input id="eula" type="checkbox" checked={eulaAccepted} onChange={(event) => setEulaAccepted(event.target.checked)} />
            <label htmlFor="eula">我已阅读并同意 <a href="https://aka.ms/MinecraftEULA" target="_blank" rel="noreferrer">Minecraft EULA</a>，确认允许创建服务端实例。</label>
          </div>
          <div className="button-row">
            <button className="secondary" onClick={() => void checkEnvironment()}>检查 Java 环境</button>
            <button className="primary" onClick={() => void createInstance()}>请求创建实例</button>
          </div>
          <p className="helper-note">Paper 下载需联网并校验 SHA-256。创建与启动都要单独审批；不会自动开放防火墙或公网端口。</p>
        </section>

        <section className="panel task-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">APPROVALS & TASKS</p><h2>任务与审批</h2></div>
            <span className="count-chip">{tasks.length} 项</span>
          </div>
          {tasks.length === 0 ? <div className="empty-state compact"><p>任务完成后会显示在这里。</p></div> : (
            <div className="task-list">
              {tasks.slice(0, 12).map((task) => (
                <article className="task-item" key={task.id}>
                  <div className="task-meta">
                    <strong>{task.toolName}</strong>
                    <span className={"task-status " + task.status}>{statusText[task.status] ?? task.status}</span>
                  </div>
                  <small>{new Date(task.createdAt).toLocaleString()} · {task.source === "dsh" ? "DSH" : "手动"}</small>
                  {task.status === "pending-approval" && (
                    <div className="approval-actions">
                      <button className="primary small" onClick={() => void approve(task.id, "approve")}>批准</button>
                      <button className="secondary small" onClick={() => void approve(task.id, "reject")}>拒绝</button>
                    </div>
                  )}
                  {task.error && <p className="task-error">{task.error}</p>}
                  {task.result !== undefined && <pre className="task-result">{JSON.stringify(task.result, null, 2)}</pre>}
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="panel instance-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">SERVER INSTANCES</p><h2>Paper 实例</h2></div>
            <button className="quiet-button" onClick={() => void submitTool("paper.instances.list", {})}>刷新实例</button>
          </div>
          {instances.length === 0 ? (
            <div className="empty-state compact"><p>批准创建任务后，在这里刷新实例。</p></div>
          ) : (
            <div className="instance-list">
              {instances.map((instance) => (
                <div className="instance-row" key={instance.instanceId}>
                  <div><strong>{instance.instanceId}</strong><small>MC {instance.minecraftVersion} · :{instance.port} · Java {instance.minimumJava}+</small></div>
                  <span className="task-status">{instance.state}</span>
                  <div className="instance-actions">
                    <button onClick={() => void submitTool("paper.instance.start", { instanceId: instance.instanceId })}>启动</button>
                    <button onClick={() => void submitTool("paper.instance.health", { instanceId: instance.instanceId })}>健康</button>
                    <button onClick={() => void submitTool("paper.instance.stop", { instanceId: instance.instanceId })}>停止</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel ai-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">DEEPSEEK HARNESS</p><h2>AI 运维对话</h2></div>
            <span className={"ai-state " + (dshStatus?.started ? "ready" : "")}><i />{dshStatus?.started ? "已连接" : "待配置"}</span>
          </div>
          <div className="chat-log">
            {chatMessages.length === 0 ? (
              <div className="chat-empty">
                <div className="ai-orbit">✳</div>
                <strong>描述你想检查或管理的服务器</strong>
                <p>DSH 会通过 MCP 发现相同的游戏工具，所有变更仍需你批准。</p>
              </div>
            ) : chatMessages.map((message, index) => (
              <div className={"chat-message " + message.role} key={index}>
                <span>{message.role === "user" ? "你" : "DSH"}</span><p>{message.text}</p>
              </div>
            ))}
            {chatBusy && <div className="chat-pending"><i />DSH 正在处理…</div>}
          </div>
          <form className="chat-form" onSubmit={sendChat}>
            <input value={chatInput} onChange={(event) => setChatInput(event.target.value)} placeholder="例如：检查这个节点的 Java 环境" />
            <button className="primary" disabled={chatBusy || !chatInput.trim()}>发送</button>
          </form>
          <p className="helper-note">首次使用前，请用项目专用 DSH Home 配置模型。详见 docs/architecture.md。</p>
        </section>

        <section className="panel event-panel">
          <div className="panel-heading"><div><p className="eyebrow">AUDIT TRAIL</p><h2>近期事件</h2></div></div>
          {events.length === 0 ? <div className="empty-state compact"><p>节点和任务事件会保存在本地记录中。</p></div> : (
            <div className="event-list">
              {events.slice(0, 10).map((item) => (
                <div className="event-row" key={item.id}>
                  <span className="event-line" />
                  <div><strong>{item.message}</strong><small>{new Date(item.at).toLocaleTimeString()} · {item.kind}</small></div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <footer className="footer"><span>AI Game Server · 开发预览</span><span>当前节点：{selectedNode ? nodes.find((node) => node.id === selectedNode)?.name ?? selectedNode : "未选择"}</span></footer>
    </main>
  );
}
