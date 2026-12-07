import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import type {
  LogEntry,
  MinecraftInstanceSummary,
  ToolExecutionResponse,
} from "@dsh-ai-game-server/contracts-core";
import { stripAnsi } from "../layout/ansi.ts";
import { CATEGORY_LABELS, INSTANCE_STATE_LABELS } from "../types/control-center.ts";
import styles from "./InstanceDetailPanel.module.css";

type DetailTab = "overview" | "files" | "logs";

const QUICK_FILES = ["server.properties", "eula.txt", "bukkit.yml", "paper-global.yml"];

interface InstanceDetailPanelProps {
  instance: MinecraftInstanceSummary;
  logs: LogEntry[];
  selectedNodeId: string;
  busy: boolean;
  onBack: () => void;
  onExecuteTool: (
    toolName: string,
    input?: Record<string, unknown>,
    silent?: boolean,
  ) => Promise<ToolExecutionResponse | null>;
}

function formatResult(value: unknown): string {
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function InstanceDetailPanel({
  instance,
  logs,
  selectedNodeId,
  busy,
  onBack,
  onExecuteTool,
}: InstanceDetailPanelProps) {
  const [tab, setTab] = useState<DetailTab>("overview");
  const [diagnosticLabel, setDiagnosticLabel] = useState("");
  const [diagnosticResult, setDiagnosticResult] = useState<string | null>(null);

  const [relativePath, setRelativePath] = useState("server.properties");
  const [fileContent, setFileContent] = useState<string | null>(null);

  const [logKeyword, setLogKeyword] = useState("");
  const [tailedLogs, setTailedLogs] = useState<string[] | null>(null);

  const running = instance.state === "running";

  const liveLogs = useMemo(() => {
    const key = logKeyword.trim().toLowerCase();
    return logs
      .filter((entry) => entry.instanceId === instance.instanceId)
      .filter((entry) => (!key ? true : entry.line.toLowerCase().includes(key)))
      .slice(-150);
  }, [instance.instanceId, logKeyword, logs]);

  const runHealthCheck = async () => {
    const res = await onExecuteTool("minecraft.instance.health", { instanceId: instance.instanceId });
    if (res?.task.status === "succeeded") {
      setDiagnosticLabel("健康检查结果");
      setDiagnosticResult(formatResult(res.task.result));
      setTab("overview");
    }
  };

  const runEnvCheck = async () => {
    const res = await onExecuteTool("minecraft.environment.check", {
      core: instance.core,
      minecraftVersion: instance.minecraftVersion,
    });
    if (res?.task.status === "succeeded") {
      setDiagnosticLabel("Java 环境检测结果");
      setDiagnosticResult(formatResult(res.task.result));
      setTab("overview");
    }
  };

  const readFile = async (path: string) => {
    const clean = path.trim();
    if (!clean) return;
    setRelativePath(clean);
    const res = await onExecuteTool("minecraft.files.read", {
      instanceId: instance.instanceId,
      relativePath: clean,
    });
    if (res?.task.status === "succeeded") {
      const payload = res.task.result as { content?: string } | string | undefined;
      if (typeof payload === "string") {
        setFileContent(payload);
      } else if (payload && typeof payload.content === "string") {
        setFileContent(payload.content);
      } else {
        setFileContent(formatResult(payload));
      }
    }
  };

  const handleReadFileSubmit = (event: FormEvent) => {
    event.preventDefault();
    void readFile(relativePath);
  };

  const handleTailLogs = async () => {
    const keyword = logKeyword.trim();
    const res = await onExecuteTool("minecraft.logs.tail", {
      instanceId: instance.instanceId,
      lines: 120,
      ...(keyword ? { keyword } : {}),
    });
    if (res?.task.status === "succeeded") {
      const payload = res.task.result as { lines?: string[] } | string[] | undefined;
      if (Array.isArray(payload)) {
        setTailedLogs(payload);
      } else if (payload && Array.isArray(payload.lines)) {
        setTailedLogs(payload.lines);
      }
    }
  };

  return (
    <div className={styles.wrap}>
      <button type="button" className={styles.backBtn} onClick={onBack}>
        ← 返回全部实例
      </button>

      <header className={styles.head}>
        <div>
          <div className={styles.titleRow}>
            <h1 className={`${styles.title} mono`}>{instance.instanceId}</h1>
            <span className={`${styles.statePill} ${running ? styles.stateRunning : ""}`}>
              <span className={`${styles.dot} ${running ? `${styles.dotRunning} pulse-live` : ""}`} />
              {INSTANCE_STATE_LABELS[instance.state] ?? instance.state}
            </span>
          </div>
          <div className={`${styles.sub} mono`}>
            {instance.core} {instance.minecraftVersion} ({CATEGORY_LABELS[instance.category] ?? instance.category}) · 端口 :{instance.port}
          </div>
        </div>

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.btnGhost}
            disabled={!selectedNodeId || busy}
            onClick={() => void runEnvCheck()}
          >
            检测 Java
          </button>
          <button
            type="button"
            className={styles.btnGhost}
            disabled={!selectedNodeId || busy}
            onClick={() => void runHealthCheck()}
          >
            健康检查
          </button>
          <button
            type="button"
            className={running ? styles.btnGhost : styles.btnPrimary}
            disabled={!selectedNodeId || busy}
            onClick={() =>
              void onExecuteTool(running ? "minecraft.instance.stop" : "minecraft.instance.start", {
                instanceId: instance.instanceId,
              })
            }
          >
            {running ? "优雅停服" : "启动实例"}
          </button>
        </div>
      </header>

      <div className={styles.tabs} role="tablist" aria-label="实例详情标签">
        {(
          [
            ["overview", "概览"],
            ["files", "沙箱配置"],
            ["logs", "实时日志"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`${styles.tab} ${tab === id ? styles.tabActive : ""}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <>
          <section className={styles.infoGrid}>
            <div className={styles.infoCard}>
              <div className={styles.infoLabel}>核心与构建</div>
              <div className={`${styles.infoValue} mono`}>
                {instance.core} #{instance.build}
              </div>
            </div>
            <div className={styles.infoCard}>
              <div className={styles.infoLabel}>监听端口</div>
              <div className={`${styles.infoValue} mono`}>:{instance.port}</div>
            </div>
            <div className={styles.infoCard}>
              <div className={styles.infoLabel}>内存配额</div>
              <div className={`${styles.infoValue} mono`}>
                {instance.minRamMb}–{instance.maxRamMb} MB
              </div>
            </div>
            <div className={styles.infoCard}>
              <div className={styles.infoLabel}>最低 Java</div>
              <div className={`${styles.infoValue} mono`}>Java {instance.minimumJava}+</div>
            </div>
          </section>

          {diagnosticResult !== null ? (
            <section className={styles.resultBox}>
              <div className={styles.resultTitle}>{diagnosticLabel}</div>
              <pre className={`${styles.codeBlock} mono`}>{diagnosticResult}</pre>
            </section>
          ) : (
            <div className={styles.hint}>
              点击上方「健康检查」或「检测 Java」获取该实例的实时诊断结果；所有启动/停止变更均会进入右侧审批队列并落库审计。
            </div>
          )}
        </>
      )}

      {tab === "files" && (
        <>
          <div className={styles.toolbar}>
            <div className={styles.quickFiles}>
              {QUICK_FILES.map((file) => (
                <button
                  key={file}
                  type="button"
                  className={`${styles.chip} ${relativePath === file ? styles.chipActive : ""} mono`}
                  disabled={!selectedNodeId || busy}
                  onClick={() => void readFile(file)}
                >
                  {file}
                </button>
              ))}
            </div>
            <form className={styles.pathForm} onSubmit={handleReadFileSubmit}>
              <input
                className={`${styles.input} mono`}
                value={relativePath}
                onChange={(e) => setRelativePath(e.target.value)}
                placeholder="相对路径（如 server.properties）"
              />
              <button type="submit" className={styles.btnPrimary} disabled={!selectedNodeId || busy}>
                读取文件
              </button>
            </form>
          </div>

          <pre className={`${styles.codeBlock} mono`}>
            {fileContent ?? "点击上方快捷文件或输入实例沙箱内的相对路径（只读模式，严禁越出实例目录）。"}
          </pre>
        </>
      )}

      {tab === "logs" && (
        <>
          <div className={styles.toolbar}>
            <input
              className={`${styles.input} mono`}
              style={{ maxWidth: 280 }}
              value={logKeyword}
              onChange={(e) => setLogKeyword(e.target.value)}
              placeholder="按关键字过滤日志（如 WARN / ERROR）"
            />
            <div className={styles.actions}>
              {tailedLogs !== null && (
                <button type="button" className={styles.btnGhost} onClick={() => setTailedLogs(null)}>
                  切回 SSE 实时流
                </button>
              )}
              <button
                type="button"
                className={styles.btnPrimary}
                disabled={!selectedNodeId || busy}
                onClick={() => void handleTailLogs()}
              >
                拉取最近 120 行
              </button>
            </div>
          </div>

          <pre className={`${styles.codeBlock} mono`}>
            {tailedLogs !== null
              ? tailedLogs.length > 0
                ? tailedLogs.map(stripAnsi).join("\n")
                : "未找到匹配的日志行。"
              : liveLogs.length > 0
                ? liveLogs.map((l) => `[${l.at.slice(11, 19)}] [${l.level.toUpperCase()}] ${stripAnsi(l.line)}`).join("\n")
                : "暂无该实例的实时日志输出，可点击「拉取最近 120 行」读取 logs/latest.log。"}
          </pre>
        </>
      )}
    </div>
  );
}
