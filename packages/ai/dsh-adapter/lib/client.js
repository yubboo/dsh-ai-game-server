window.__ModuleLoader__.load({
  id: "@dsh-ai-game-server/dsh-adapter",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// packages/ai/dsh-adapter/src/client.tsx
var client_exports = {};
__export(client_exports, {
  apply: () => apply,
  default: () => client_default,
  inject: () => inject,
  name: () => name
});
module.exports = __toCommonJS(client_exports);
var import_react = require("react");
var import_jsx_runtime = require("react/jsx-runtime");
var OWN_PACKAGE_NAMES = /* @__PURE__ */ new Set(["dsh-ai-game-server", "@dsh-ai-game-server/dsh-adapter"]);
function isOwnBundleSubject(subject) {
  if (!subject || typeof subject !== "object") return false;
  const s = subject;
  if (s.kind === "bundle" && s.pkg?.name && OWN_PACKAGE_NAMES.has(s.pkg.name)) return true;
  if (s.kind === "row" && s.pkg?.name && OWN_PACKAGE_NAMES.has(s.pkg.name)) return true;
  return false;
}
function getSubjectVersion(subject) {
  if (!subject || typeof subject !== "object") return void 0;
  const s = subject;
  const v = s.pkg?.version?.trim().replace(/^v/i, "");
  return v || void 0;
}
function compareSemverClient(a, b) {
  const parse = (v) => v.trim().replace(/^v/i, "").split("-", 1)[0].split(".").map((n) => Number.parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i += 1) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da !== db) return da > db ? 1 : -1;
  }
  return 0;
}
function resolveEffectiveStatus(status, subject) {
  if (!status) return null;
  const subjectVer = getSubjectVersion(subject);
  if (!subjectVer || !status.latestVersion) return status;
  return {
    ...status,
    currentVersion: subjectVer,
    updateAvailable: compareSemverClient(status.latestVersion, subjectVer) > 0
  };
}
function usePluginUpdateStatus() {
  const [status, setStatus] = (0, import_react.useState)(null);
  const [checking, setChecking] = (0, import_react.useState)(false);
  const [updating, setUpdating] = (0, import_react.useState)(false);
  const [updateMsg, setUpdateMsg] = (0, import_react.useState)("");
  const check = (0, import_react.useCallback)(async (force = false) => {
    setChecking(true);
    try {
      const res = await fetch(`/api/dsh-game-server/update-check${force ? "?force=1" : ""}`);
      if (!res.ok) {
        setStatus({
          currentVersion: "unknown",
          latestVersion: null,
          updateAvailable: false,
          checkedAt: (/* @__PURE__ */ new Date()).toISOString(),
          source: "error",
          repoUrl: "https://github.com/yubboo/dsh-ai-game-server",
          releaseUrl: "https://github.com/yubboo/dsh-ai-game-server",
          installSpec: "https://github.com/yubboo/dsh-ai-game-server",
          error: `\u66F4\u65B0\u68C0\u67E5\u63A5\u53E3\u8FD4\u56DE HTTP ${res.status}`
        });
        return;
      }
      const data = await res.json();
      setStatus(data);
    } catch (err) {
      setStatus({
        currentVersion: "unknown",
        latestVersion: null,
        updateAvailable: false,
        checkedAt: (/* @__PURE__ */ new Date()).toISOString(),
        source: "error",
        repoUrl: "https://github.com/yubboo/dsh-ai-game-server",
        releaseUrl: "https://github.com/yubboo/dsh-ai-game-server",
        installSpec: "https://github.com/yubboo/dsh-ai-game-server",
        error: err instanceof Error ? err.message : String(err)
      });
    } finally {
      setChecking(false);
    }
  }, []);
  const triggerUpdate = (0, import_react.useCallback)(async () => {
    setUpdating(true);
    setUpdateMsg("");
    try {
      const res = await fetch("/api/dsh-game-server/self-update", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setUpdateMsg(`\u66F4\u65B0\u5931\u8D25\uFF1A${data.error ?? `HTTP ${res.status}`}`);
        return;
      }
      if (data.application === "restart-required") {
        setUpdateMsg(`\u2714 \u5DF2\u5B89\u88C5 v${data.targetVersion ?? ""}\uFF0C\u5F53\u524D\u73AF\u5883\u672A\u5F00\u542F HMR\uFF0C\u8BF7\u91CD\u542F DSH \u751F\u6548\u3002`);
      } else {
        setUpdateMsg(`\u2714 \u5DF2\u70ED\u66F4\u65B0\u5230 v${data.targetVersion ?? ""}\uFF0C\u6B63\u5728\u81EA\u52A8\u5237\u65B0\u754C\u9762\uFF08\u65E0\u9700\u91CD\u542F DSH\uFF09...`);
        setTimeout(() => {
          if (typeof window !== "undefined") window.location.reload();
        }, 800);
      }
    } catch (err) {
      setUpdateMsg(`\u66F4\u65B0\u5931\u8D25\uFF1A${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setUpdating(false);
    }
  }, []);
  (0, import_react.useEffect)(() => {
    void check(false);
  }, [check]);
  return { status, checking, updating, updateMsg, check, triggerUpdate };
}
var CATEGORY_ZH = {
  vanilla: "\u539F\u7248\u7AEF",
  plugin: "\u63D2\u4EF6\u7AEF",
  modded: "\u6A21\u7EC4\u7AEF",
  hybrid: "\u6DF7\u5408\u7AEF",
  proxy: "\u7FA4\u7EC4\u7AEF"
};
var PANEL_STYLE_ID = "dsh-ai-game-server/panel.css";
var PANEL_CSS = `
.dgs-wrap {
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: 100%;
  overflow-y: auto;
  padding: 14px;
  color: var(--dsw-alias-label-primary, #e6edf5);
  font-size: 13px;
  box-sizing: border-box;
}
.dgs-card {
  background: var(--dsw-alias-bg-layer-1, rgba(128,128,128,0.08));
  border: 1px solid var(--dsw-alias-border-l3, rgba(128,128,128,0.22));
  border-radius: 10px;
  padding: 12px;
}
.dgs-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
.dgs-title { font-weight: 600; font-size: 14px; margin: 0; }
.dgs-muted { color: var(--dsw-alias-label-secondary, #8fa0b5); font-size: 12px; }
.dgs-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.dgs-btn {
  padding: 5px 10px;
  border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(128,128,128,0.3));
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 12px;
}
.dgs-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.16));
}
.dgs-btn.primary {
  background: rgba(59,130,246,0.22);
  border-color: rgba(59,130,246,0.55);
}
.dgs-btn.primary:hover:not(:disabled) {
  background: rgba(59,130,246,0.34);
}
.dgs-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.dgs-workbench {
  max-width: 1120px;
  margin: 0 auto;
  padding: 24px 28px 36px;
  height: 100%;
  overflow-y: auto;
  box-sizing: border-box;
  color: var(--dsw-alias-label-primary, #e6edf5);
  font-size: 13px;
}
.dgs-wb-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(300px, 0.95fr);
  gap: 16px;
  align-items: start;
}
@media (max-width: 860px) {
  .dgs-wb-grid { grid-template-columns: 1fr; }
}
.dgs-settings {
  display: flex;
  flex-direction: column;
  gap: 14px;
  color: var(--dsw-alias-label-primary, #e6edf5);
  font-size: 13px;
}
.dgs-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.dgs-label {
  font-size: 12px;
  color: var(--dsw-alias-label-secondary, #8fa0b5);
}
.dgs-ws-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, #8fa0b5);
  cursor: pointer;
}
.dgs-ws-trigger:hover,
.dgs-ws-trigger.active {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.18));
  color: var(--dsw-alias-label-primary, #e6edf5);
}
.dgs-subnav-drawer {
  position: fixed;
  top: 44px;
  left: 260px;
  bottom: 12px;
  width: 244px;
  z-index: 60;
  display: flex;
  flex-direction: column;
  background: var(--dsw-alias-bg-layer-1, #181a1f);
  border: 1px solid var(--dsw-alias-border-l3, rgba(128,128,128,0.26));
  border-radius: 12px;
  box-shadow: 0 12px 32px rgba(0,0,0,0.42);
  color: var(--dsw-alias-label-primary, #e6edf5);
  overflow: hidden;
  font-size: 13px;
}
.dgs-subnav-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  border-bottom: 1px solid var(--dsw-alias-border-l3, rgba(128,128,128,0.18));
}
.dgs-subnav-body {
  flex: 1;
  overflow-y: auto;
  padding: 10px 8px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dgs-subnav-group-title {
  padding: 0 8px 4px;
  font-size: 11px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary, #8fa0b5);
  letter-spacing: 0.03em;
}
.dgs-subnav-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 12.5px;
  text-align: left;
}
.dgs-subnav-item:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.16));
}
.dgs-subnav-item.active {
  background: rgba(59,130,246,0.18);
  color: #93c5fd;
}
.dgs-subnav-tag {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(128,128,128,0.28));
  color: var(--dsw-alias-label-secondary, #8fa0b5);
}
.dgs-input {
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(128,128,128,0.3));
  background: transparent;
  color: inherit;
  font-size: 12px;
  width: 100%;
  box-sizing: border-box;
}
.dgs-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-bottom: 8px; }
.dgs-chip {
  padding: 4px 8px;
  border-radius: 999px;
  font-size: 11px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(128,128,128,0.28));
}
.dgs-chip.ready { border-color: #22c55e; }
.dgs-chip.planned { opacity: 0.6; }
.dgs-banner { padding: 8px 10px; border-radius: 8px; font-size: 12px; }
.dgs-banner.ok { background: rgba(34,197,94,0.14); border: 1px solid rgba(34,197,94,0.45); }
.dgs-banner.err { background: rgba(239,68,68,0.14); border: 1px solid rgba(239,68,68,0.45); }
.dgs-log {
  margin: 0;
  padding: 8px;
  border-radius: 8px;
  background: rgba(0,0,0,0.22);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 11px;
  max-height: 200px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
}
`;
function ensurePanelCss() {
  if (typeof document === "undefined") return;
  if (document.querySelector(`style[data-plugin-css="${PANEL_STYLE_ID}"]`)) return;
  const style = document.createElement("style");
  style.dataset.plugin = "dsh-ai-game-server";
  style.dataset.pluginCss = PANEL_STYLE_ID;
  style.textContent = PANEL_CSS;
  document.head.appendChild(style);
}
function ServerGlyph({ size = 18 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { width: size, height: size, viewBox: "0 0 20 20", fill: "none", "aria-hidden": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "3", y: "3.5", width: "14", height: "5", rx: "1.4", stroke: "currentColor", strokeWidth: "1.4" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "3", y: "11.5", width: "14", height: "5", rx: "1.4", stroke: "currentColor", strokeWidth: "1.4" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "6.5", cy: "6", r: "0.9", fill: "currentColor" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("circle", { cx: "6.5", cy: "14", r: "0.9", fill: "currentColor" })
  ] });
}
function SubnavMenuGlyph({ size = 15 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("svg", { width: size, height: size, viewBox: "0 0 20 20", fill: "none", "aria-hidden": "true", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("rect", { x: "2.5", y: "3.5", width: "15", height: "13", rx: "2.2", stroke: "currentColor", strokeWidth: "1.4" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M7.5 3.5V16.5", stroke: "currentColor", strokeWidth: "1.4" }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("path", { d: "M10.5 7.5H14.5M10.5 10.5H14.5M10.5 13.5H13", stroke: "currentColor", strokeWidth: "1.3", strokeLinecap: "round" })
  ] });
}
var SECONDARY_MENU_DIRECTORY = [
  {
    title: "\u670D\u52A1\u7AEF\u7BA1\u7406",
    items: [
      { id: "instances", label: "\u5B9E\u4F8B\u603B\u89C8", action: "workbench", section: "instances" },
      { id: "create", label: "\u5FEB\u901F\u5EFA\u670D\uFF08Paper / \u591A\u6838\u5FC3\uFF09", action: "workbench", section: "create" },
      { id: "env-check", label: "Java \u4E0E\u73AF\u5883\u68C0\u6D4B", action: "workbench", section: "env-check" }
    ]
  },
  {
    title: "\u8FD0\u7EF4\u4E0E\u6392\u969C",
    items: [
      { id: "logs", label: "\u5B9E\u65F6\u63A7\u5236\u53F0\u65E5\u5FD7", action: "workbench", section: "logs" },
      { id: "configs", label: "\u914D\u7F6E\u6587\u4EF6\u6C99\u7BB1\u7BA1\u7406", badge: "\u89C4\u5212\u4E2D", action: "planned" },
      { id: "crash", label: "\u5D29\u6E83\u62A5\u544A\u5206\u6790", badge: "\u89C4\u5212\u4E2D", action: "planned" }
    ]
  },
  {
    title: "\u751F\u6001\u4E0E\u6269\u5C55",
    items: [
      { id: "plugins-mods", label: "\u63D2\u4EF6\u4E0E\u6A21\u7EC4\u4E2D\u5FC3", badge: "\u89C4\u5212\u4E2D", action: "planned" },
      { id: "snapshots", label: "\u5B9E\u4F8B\u5FEB\u7167\u4E0E\u56DE\u6EDA", badge: "\u89C4\u5212\u4E2D", action: "planned" }
    ]
  }
];
var sharedLayoutSelectPanel;
function WorkspaceSecondaryMenuAction() {
  ensurePanelCss();
  const [open, setOpen] = (0, import_react.useState)(false);
  const [activeId, setActiveId] = (0, import_react.useState)("instances");
  const [hint, setHint] = (0, import_react.useState)("");
  (0, import_react.useEffect)(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);
  const onSelectItem = (item) => {
    setActiveId(item.id);
    if (item.action === "planned") {
      setHint(`\u300C${item.label}\u300D\u5DF2\u9884\u7559\u76EE\u5F55\u5165\u53E3\uFF0C\u5C06\u5728\u540E\u7EED\u7248\u672C\u63A5\u5165\u3002`);
      return;
    }
    setHint("");
    try {
      sharedLayoutSelectPanel?.("dsh-ai-game-server");
    } catch {
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("dgs:navigate", { detail: { section: item.section ?? item.id } }));
    }
    setOpen(false);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "button",
      {
        type: "button",
        className: `dgs-ws-trigger${open ? " active" : ""}`,
        title: "\u5DE6\u4E8C\u4F1A\u8BDD\u83DC\u5355\u76EE\u5F55\uFF08\u6E38\u620F\u670D\u52A1\u5668\uFF09",
        "aria-label": "\u5DE6\u4E8C\u4F1A\u8BDD\u83DC\u5355\u76EE\u5F55",
        "aria-expanded": open,
        onClick: () => setOpen((v) => !v),
        children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(SubnavMenuGlyph, {})
      }
    ),
    open ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", { className: "dgs-subnav-drawer", "aria-label": "\u5DE6\u4E8C\u83DC\u5355\u76EE\u5F55", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-subnav-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-row", style: { gap: 6 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ServerGlyph, { size: 16 }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { style: { fontSize: 13 }, children: "\u529F\u80FD\u83DC\u5355\u76EE\u5F55" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "dgs-ws-trigger", title: "\u6536\u8D77\u76EE\u5F55 (Esc)", onClick: () => setOpen(false), children: "\u2715" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-subnav-body", children: [
        SECONDARY_MENU_DIRECTORY.map((group) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dgs-subnav-group-title", children: group.title }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { display: "flex", flexDirection: "column", gap: 2 }, children: group.items.map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
            "button",
            {
              type: "button",
              className: `dgs-subnav-item${activeId === item.id ? " active" : ""}`,
              onClick: () => onSelectItem(item),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: item.label }),
                item.badge ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dgs-subnav-tag", children: item.badge }) : null
              ]
            },
            item.id
          )) })
        ] }, group.title)),
        hint ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dgs-muted", style: { padding: "6px 8px", borderTop: "1px solid rgba(128,128,128,0.18)" }, children: hint }) : null
      ] })
    ] }) : null
  ] });
}
function GameServerPanel() {
  ensurePanelCss();
  const [state, setState] = (0, import_react.useState)(null);
  const [instanceId, setInstanceId] = (0, import_react.useState)("survival-main");
  const [core, setCore] = (0, import_react.useState)("paper");
  const [version, setVersion] = (0, import_react.useState)("1.21.4");
  const [port, setPort] = (0, import_react.useState)(25565);
  const [maxRamMb, setMaxRamMb] = (0, import_react.useState)(4096);
  const [eulaAccepted, setEulaAccepted] = (0, import_react.useState)(false);
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [notice, setNotice] = (0, import_react.useState)("");
  const [error, setError] = (0, import_react.useState)("");
  const [selectedLogs, setSelectedLogs] = (0, import_react.useState)([]);
  const { status: updateStatus, checking: checkingUpdate, check: checkUpdate } = usePluginUpdateStatus();
  const loadState = (0, import_react.useCallback)(async () => {
    try {
      const res = await fetch("/api/dsh-game-server/state");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "\u8BFB\u53D6\u72B6\u6001\u5931\u8D25");
      setState(data);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);
  (0, import_react.useEffect)(() => {
    void loadState();
    const timer = setInterval(() => void loadState(), 5e3);
    return () => clearInterval(timer);
  }, [loadState]);
  const callApi = async (path, init) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/dsh-game-server${path}`, {
        headers: { "Content-Type": "application/json" },
        ...init
      });
      const data = await res.json();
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
      body: JSON.stringify({ core, minecraftVersion: version })
    });
    if (res) {
      setNotice(
        res.compatible ? `Java ${String(res.javaMajor)} \u6EE1\u8DB3 ${core} ${version} \u8981\u6C42\uFF08\u6700\u4F4E Java ${String(res.requiredJava)}\uFF09` : `Java \u4E0D\u517C\u5BB9\uFF1A\u5F53\u524D ${String(res.javaMajor ?? "\u672A\u5B89\u88C5")}\uFF0C\u9700\u8981 Java ${String(res.requiredJava)}+`
      );
    }
  };
  const handleCreate = async (event) => {
    event.preventDefault();
    if (!eulaAccepted) {
      setError("\u521B\u5EFA Minecraft \u5B9E\u4F8B\u524D\u5FC5\u987B\u5148\u660E\u786E\u52FE\u9009\u540C\u610F Mojang EULA");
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
        eulaAccepted: true
      })
    });
    if (res) setNotice(`\u5B9E\u4F8B ${instanceId} \u521B\u5EFA\u6210\u529F\uFF01`);
  };
  const handleInstanceAction = async (id, action) => {
    const method = action === "start" || action === "stop" ? "POST" : "GET";
    const res = await callApi(`/instances/${encodeURIComponent(id)}/${action}`, { method });
    if (!res) return;
    if (action === "logs" && Array.isArray(res.lines)) {
      setSelectedLogs(res.lines);
      setNotice(`\u5DF2\u8BFB\u53D6 ${id} \u6700\u8FD1 ${res.lines.length} \u884C\u65E5\u5FD7`);
    } else if (typeof res.message === "string") {
      setNotice(`${id}: ${res.message}`);
    } else {
      setNotice(`${id} ${action} \u5B8C\u6210`);
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-wrap", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", { className: "dgs-title", children: [
          "\u6E38\u620F\u670D\u52A1\u5668\u63A7\u5236\u9762\u677F",
          state?.pluginVersion ? ` v${state.pluginVersion}` : ""
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "dgs-btn", onClick: () => void checkUpdate(true), disabled: checkingUpdate, children: checkingUpdate ? "\u68C0\u67E5\u4E2D..." : "\u68C0\u67E5\u66F4\u65B0" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "dgs-btn", onClick: () => void loadState(), disabled: busy, children: "\u5237\u65B0" })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-muted", children: [
        "\u672C\u5730\u5B58\u50A8\u76EE\u5F55\uFF1A",
        state?.instancesDir ?? "\u52A0\u8F7D\u4E2D...",
        " \xB7 \u76F4\u63A5\u5728\u5DE6\u4FA7\u5BF9\u8BDD\u8BA9\u5927\u80A5\u9C7C\u67E5\u73AF\u5883\u3001\u5F00\u670D\u3001\u8BFB\u65E5\u5FD7\u6392\u969C"
      ] }),
      updateStatus?.updateAvailable && updateStatus.latestVersion && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-banner ok", style: { marginTop: 8 }, children: [
        "\u53D1\u73B0\u65B0\u7248\u672C ",
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
          "v",
          updateStatus.latestVersion
        ] }),
        "\uFF08\u5F53\u524D v",
        updateStatus.currentVersion,
        "\uFF09\xB7",
        " ",
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", { href: updateStatus.releaseUrl, target: "_blank", rel: "noreferrer", children: "\u67E5\u770B GitHub \u66F4\u65B0" })
      ] })
    ] }),
    error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dgs-banner err", children: error }),
    notice && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dgs-banner ok", children: notice }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dgs-head", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { className: "dgs-title", children: "Minecraft \u4E94\u5927\u7C7B\u6838\u5FC3" }) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dgs-row", children: (state?.cores ?? []).map((item) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: item.implemented ? "dgs-chip ready" : "dgs-chip planned", children: [
        item.name,
        " \xB7 ",
        CATEGORY_ZH[item.category] ?? item.category,
        item.implemented ? " \u2714" : " (\u8BA1\u5212)"
      ] }, item.id)) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { className: "dgs-title", children: "\u521B\u5EFA\u672C\u5730\u5B9E\u4F8B" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "dgs-btn", onClick: () => void handleCheckEnv(), disabled: busy, children: "\u68C0\u6D4B Java \u73AF\u5883" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", { onSubmit: handleCreate, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-grid", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dgs-muted", children: "\u6838\u5FC3" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("select", { className: "dgs-input", value: core, onChange: (e) => setCore(e.target.value), children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "paper", children: "Paper\uFF08\u63D2\u4EF6\u7AEF \xB7 \u5DF2\u5B9E\u6D4B\uFF09" }) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dgs-muted", children: "\u5B9E\u4F8B ID" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { className: "dgs-input", value: instanceId, onChange: (e) => setInstanceId(e.target.value), required: true })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dgs-muted", children: "MC \u7248\u672C" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { className: "dgs-input", value: version, onChange: (e) => setVersion(e.target.value), required: true })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dgs-muted", children: "\u7AEF\u53E3 / \u6700\u5927\u5185\u5B58(MB)" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-row", children: [
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                "input",
                {
                  className: "dgs-input",
                  style: { width: "46%" },
                  type: "number",
                  value: port,
                  onChange: (e) => setPort(Number(e.target.value))
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                "input",
                {
                  className: "dgs-input",
                  style: { width: "46%" },
                  type: "number",
                  value: maxRamMb,
                  onChange: (e) => setMaxRamMb(Number(e.target.value))
                }
              )
            ] })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dgs-row", style: { marginBottom: 8 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", { type: "checkbox", checked: eulaAccepted, onChange: (e) => setEulaAccepted(e.target.checked) }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "dgs-muted", children: [
            "\u6211\u5DF2\u540C\u610F",
            " ",
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", { href: "https://aka.ms/MinecraftEULA", target: "_blank", rel: "noreferrer", children: "Mojang EULA" })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "submit", className: "dgs-btn", disabled: busy, children: "\u521B\u5EFA\u5B9E\u4F8B\uFF08SHA-256 \u6821\u9A8C\uFF09" })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dgs-head", children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", { className: "dgs-title", children: [
        "\u672C\u5730\u5B9E\u4F8B\u5217\u8868\uFF08",
        state?.instances.length ?? 0,
        "\uFF09"
      ] }) }),
      !state || state.instances.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dgs-muted", children: "\u6682\u65E0\u672C\u5730\u5B9E\u4F8B\u3002\u4F60\u53EF\u4EE5\u5728\u4E0A\u65B9\u521B\u5EFA\uFF0C\u6216\u76F4\u63A5\u5BF9\u5927\u80A5\u9C7C\u8BF4\u201C\u5E2E\u6211\u5EFA\u4E00\u4E2A Paper \u670D\u201D\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: state.instances.map((inst) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-card", style: { padding: 10 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-head", style: { marginBottom: 6 }, children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
            inst.instanceId,
            " (",
            inst.core,
            " ",
            inst.minecraftVersion,
            ")"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dgs-chip", children: inst.state })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-row", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "dgs-btn", disabled: busy, onClick: () => void handleInstanceAction(inst.instanceId, "start"), children: "\u542F\u52A8" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "dgs-btn", disabled: busy, onClick: () => void handleInstanceAction(inst.instanceId, "stop"), children: "\u4F18\u96C5\u505C\u670D" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "dgs-btn", disabled: busy, onClick: () => void handleInstanceAction(inst.instanceId, "health"), children: "\u5065\u5EB7\u68C0\u67E5" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "dgs-btn", disabled: busy, onClick: () => void handleInstanceAction(inst.instanceId, "logs"), children: "\u67E5\u65E5\u5FD7" })
        ] })
      ] }, inst.instanceId)) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dgs-head", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { className: "dgs-title", children: "\u670D\u52A1\u7AEF\u65E5\u5FD7" }) }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("pre", { className: "dgs-log", children: selectedLogs.length > 0 ? selectedLogs.join("\n") : (state?.logs ?? []).length > 0 ? state.logs.map((l) => `[${l.at.slice(11, 19)}] [${l.instanceId}] ${l.line}`).join("\n") : "\u6682\u65E0\u65E5\u5FD7\u8F93\u51FA\u3002" })
    ] })
  ] });
}
function PluginDetailUpdateBadge({ subject }) {
  ensurePanelCss();
  const { status: rawStatus } = usePluginUpdateStatus();
  const status = resolveEffectiveStatus(rawStatus, subject);
  if (!isOwnBundleSubject(subject) || !status?.updateAvailable || !status.latestVersion) {
    return null;
  }
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "dgs-chip ready", style: { marginLeft: 8 }, children: [
    "\u53EF\u66F4\u65B0\u5230 v",
    status.latestVersion
  ] });
}
function PluginDetailUpdateAction({ subject }) {
  ensurePanelCss();
  const { status: rawStatus, updating, updateMsg, triggerUpdate } = usePluginUpdateStatus();
  const status = resolveEffectiveStatus(rawStatus, subject);
  if (!isOwnBundleSubject(subject) || !status?.updateAvailable || !status.latestVersion || !status.canSelfUpdate) {
    return null;
  }
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "dgs-row", style: { marginRight: 8 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "button",
      {
        type: "button",
        className: "dgs-btn primary",
        disabled: updating,
        onClick: () => void triggerUpdate(),
        children: updating ? "\u66F4\u65B0\u4E2D..." : `\u66F4\u65B0\u5230 v${status.latestVersion}`
      }
    ),
    updateMsg ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dgs-muted", style: { color: updateMsg.startsWith("\u2714") ? "#22c55e" : "#f59e0b" }, children: updateMsg }) : null
  ] });
}
function PluginDetailVersionSection({ subject }) {
  ensurePanelCss();
  const { status: rawStatus, checking, updating, updateMsg, check, triggerUpdate } = usePluginUpdateStatus();
  const status = resolveEffectiveStatus(rawStatus, subject);
  const [copied, setCopied] = (0, import_react.useState)(false);
  if (!isOwnBundleSubject(subject)) return null;
  const hhmm = status?.checkedAt ? status.checkedAt.slice(11, 16) : "--:--";
  const copyInstallUrl = async () => {
    if (!status?.installSpec) return;
    try {
      await navigator.clipboard.writeText(status.installSpec);
      setCopied(true);
      setTimeout(() => setCopied(false), 2e3);
    } catch {
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { marginTop: 16 }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-head", style: { marginBottom: 8 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { style: { fontWeight: 600, fontSize: 13 }, children: "\u7248\u672C\uFF08GitHub \u81EA\u52A8\u68C0\u67E5\uFF09" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "dgs-btn", disabled: checking, onClick: () => void check(true), children: checking ? "\u68C0\u67E5\u4E2D..." : "\u91CD\u65B0\u68C0\u67E5" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dgs-card", children: !status ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dgs-muted", children: "\u6B63\u5728\u68C0\u67E5 GitHub \u6700\u65B0\u7248\u672C..." }) : status.source === "error" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-muted", children: [
      "\u68C0\u67E5\u5931\u8D25\uFF1A",
      status.error ?? "\u65E0\u6CD5\u8FDE\u63A5 GitHub",
      "\uFF08\u5F53\u524D\u7248\u672C v",
      status.currentVersion,
      "\uFF09"
    ] }) : status.updateAvailable && status.latestVersion ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-head", style: { marginBottom: 0 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { children: [
            "\u53EF\u66F4\u65B0\u5230 v",
            status.latestVersion
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-muted", children: [
            "\u5F53\u524D\u5DF2\u5B89\u88C5 v",
            status.currentVersion,
            " \xB7 \u68C0\u67E5\u4E8E ",
            hhmm,
            " \xB7 \u6765\u6E90 GitHub",
            status.latestCommit ? ` \xB7 \u6700\u65B0\u63A8\u9001 ${status.latestCommit}${status.latestCommitMessage ? ` (${status.latestCommitMessage})` : ""}` : ""
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-row", children: [
          status.canSelfUpdate ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "button",
            {
              type: "button",
              className: "dgs-btn primary",
              disabled: updating,
              onClick: () => void triggerUpdate(),
              children: updating ? "\u66F4\u65B0\u4E2D..." : `\u4E00\u952E\u66F4\u65B0\u5230 v${status.latestVersion}`
            }
          ) : null,
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "dgs-btn", onClick: () => void copyInstallUrl(), children: copied ? "\u5DF2\u590D\u5236\u5730\u5740" : "\u590D\u5236\u5B89\u88C5\u5730\u5740" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", { className: "dgs-btn", href: status.releaseUrl, target: "_blank", rel: "noreferrer", style: { textDecoration: "none" }, children: "\u67E5\u770B\u66F4\u65B0" })
        ] })
      ] }),
      updateMsg ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dgs-muted", style: { color: updateMsg.startsWith("\u2714") ? "#22c55e" : "#f59e0b" }, children: updateMsg }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dgs-muted", children: status.canSelfUpdate ? "\u70B9\u51FB\u300C\u4E00\u952E\u66F4\u65B0\u300D\u5C06\u901A\u8FC7 DSH pluginManager \u81EA\u52A8\u62C9\u53D6 GitHub \u6700\u65B0\u7248\u672C\uFF1B\u5982\u9047\u5F02\u5E38\u4E5F\u53EF\u5378\u8F7D\u540E\u7C98\u8D34\u4ED3\u5E93\u5730\u5740\u91CD\u88C5\u3002" : `\u66F4\u65B0\u65B9\u5F0F\uFF1A\u70B9\u51FB\u53F3\u4E0A\u89D2\u300C\u5378\u8F7D\u300D\u540E\uFF0C\u5728\u300C\u6DFB\u52A0\u63D2\u4EF6\u300D\u4E2D\u7C98\u8D34 ${status.installSpec} \u5373\u53EF\u5347\u7EA7\u5230\u6700\u65B0\u7248\u672C\u3002` })
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-head", style: { marginBottom: 0 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("strong", { style: { color: "#22c55e" }, children: [
          "\u2714 \u5DF2\u662F\u6700\u65B0\u7248\u672C\uFF08v",
          status.currentVersion,
          "\uFF09"
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-muted", children: [
          "\u4E0A\u6B21\u68C0\u67E5\u4E8E ",
          hhmm,
          " \xB7 \u6765\u6E90 GitHub (",
          status.source === "github-release" ? "Release" : "main \u5206\u652F",
          status.latestVersion ? ` v${status.latestVersion}` : "",
          ")",
          status.latestCommit ? ` \xB7 \u6700\u65B0\u63A8\u9001 ${status.latestCommit}${status.latestCommitMessage ? ` (${status.latestCommitMessage})` : ""}` : ""
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", { className: "dgs-btn", href: status.repoUrl, target: "_blank", rel: "noreferrer", style: { textDecoration: "none" }, children: "\u67E5\u770B\u4ED3\u5E93" })
    ] }) })
  ] });
}
function GameServerWorkbenchPage() {
  ensurePanelCss();
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-workbench", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dgs-head", style: { marginBottom: 16 }, children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-row", style: { gap: 10 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(ServerGlyph, { size: 22 }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", { className: "dgs-title", style: { fontSize: 18 }, children: "\u6E38\u620F\u670D\u52A1\u5668\u5DE5\u4F5C\u53F0" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dgs-muted", children: "Minecraft \u4E94\u5927\u7C7B\u591A\u6838\u5FC3\u7BA1\u7406 \xB7 \u73AF\u5883\u68C0\u6D4B \xB7 \u539F\u751F\u5BA1\u6279\u4E0E\u5B9E\u65F6\u65E5\u5FD7" })
      ] })
    ] }) }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GameServerPanel, {})
  ] });
}
function GameServerSettingsSection() {
  ensurePanelCss();
  const [settings, setSettings] = (0, import_react.useState)(null);
  const [settingsFile, setSettingsFile] = (0, import_react.useState)("");
  const [pluginVersion, setPluginVersion] = (0, import_react.useState)("");
  const [saving, setSaving] = (0, import_react.useState)(false);
  const [notice, setNotice] = (0, import_react.useState)(null);
  const { status, checking, updating, updateMsg, check, triggerUpdate } = usePluginUpdateStatus();
  const loadSettings = (0, import_react.useCallback)(async () => {
    try {
      const res = await fetch("/api/dsh-game-server/settings");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setSettings(data.settings);
      setSettingsFile(data.settingsFile ?? "");
      setPluginVersion(data.pluginVersion ?? "");
    } catch (error) {
      setNotice({ kind: "err", text: `\u8BFB\u53D6\u8BBE\u7F6E\u5931\u8D25\uFF1A${error instanceof Error ? error.message : String(error)}` });
    }
  }, []);
  (0, import_react.useEffect)(() => {
    void loadSettings();
  }, [loadSettings]);
  const onSave = async (e) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/dsh-game-server/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings)
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      if (data.settings) setSettings(data.settings);
      setNotice({ kind: "ok", text: "\u8BBE\u7F6E\u5DF2\u4FDD\u5B58\u5E76\u7ACB\u5373\u751F\u6548\u3002" });
    } catch (error) {
      setNotice({ kind: "err", text: `\u4FDD\u5B58\u5931\u8D25\uFF1A${error instanceof Error ? error.message : String(error)}` });
    } finally {
      setSaving(false);
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-settings", children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-head", style: { marginBottom: 0 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", { className: "dgs-title", style: { fontSize: 16 }, children: "\u6E38\u620F\u670D\u52A1\u5668\u8BBE\u7F6E" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-muted", children: [
          "\u5F53\u524D\u63D2\u4EF6\u7248\u672C\uFF1A",
          pluginVersion ? `v${pluginVersion}` : "\u8BFB\u53D6\u4E2D...",
          settingsFile ? ` \xB7 \u914D\u7F6E\u6587\u4EF6\uFF1A${settingsFile}` : ""
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "dgs-btn", disabled: checking, onClick: () => void check(true), children: checking ? "\u68C0\u67E5\u4E2D..." : "\u68C0\u67E5\u66F4\u65B0" })
    ] }),
    notice ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: `dgs-banner ${notice.kind}`, children: notice.text }) : null,
    !settings ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dgs-card", children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dgs-muted", children: "\u6B63\u5728\u52A0\u8F7D\u6E38\u620F\u670D\u52A1\u5668\u914D\u7F6E..." }) }) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", { className: "dgs-card", onSubmit: onSave, style: { display: "flex", flexDirection: "column", gap: 12 }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-field", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { className: "dgs-label", children: "\u5B9E\u4F8B\u5B58\u50A8\u76EE\u5F55\uFF08instancesDir\uFF09" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "input",
          {
            className: "dgs-input",
            value: settings.instancesDir,
            onChange: (e) => setSettings({ ...settings, instancesDir: e.target.value }),
            placeholder: "\u4F8B\u5982 C:\\Users\\...\\game-servers"
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-grid", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { className: "dgs-label", children: "\u9ED8\u8BA4\u670D\u52A1\u7AEF\u6838\u5FC3" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
            "select",
            {
              className: "dgs-input",
              value: settings.defaultCore,
              onChange: (e) => setSettings({ ...settings, defaultCore: e.target.value }),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "paper", children: "Paper\uFF08\u63D2\u4EF6\u7AEF \xB7 \u5DF2\u5B9E\u73B0\uFF09" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "vanilla", children: "Vanilla\uFF08\u539F\u7248\u7AEF\uFF09" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "purpur", children: "Purpur\uFF08\u63D2\u4EF6\u7AEF\uFF09" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "fabric", children: "Fabric\uFF08\u6A21\u7EC4\u7AEF\uFF09" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "neoforge", children: "NeoForge\uFF08\u6A21\u7EC4\u7AEF\uFF09" }),
                /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", { value: "velocity", children: "Velocity\uFF08\u7FA4\u7EC4\u7AEF\uFF09" })
              ]
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { className: "dgs-label", children: "\u9ED8\u8BA4 Minecraft \u7248\u672C" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "input",
            {
              className: "dgs-input",
              value: settings.defaultMinecraftVersion,
              onChange: (e) => setSettings({ ...settings, defaultMinecraftVersion: e.target.value }),
              placeholder: "1.21.4"
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { className: "dgs-label", children: "\u9ED8\u8BA4\u6E38\u620F\u7AEF\u53E3" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
            "input",
            {
              className: "dgs-input",
              type: "number",
              value: settings.defaultPort,
              onChange: (e) => setSettings({ ...settings, defaultPort: Number(e.target.value) || 25565 })
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-field", children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", { className: "dgs-label", children: "\u9ED8\u8BA4\u5185\u5B58\u533A\u95F4\uFF08MB\uFF09" }),
          /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-row", style: { flexWrap: "nowrap" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "input",
              {
                className: "dgs-input",
                type: "number",
                value: settings.defaultMinRamMb,
                onChange: (e) => setSettings({ ...settings, defaultMinRamMb: Number(e.target.value) || 1024 }),
                title: "\u6700\u5C0F\u5185\u5B58 MB"
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "dgs-muted", children: "~" }),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "input",
              {
                className: "dgs-input",
                type: "number",
                value: settings.defaultMaxRamMb,
                onChange: (e) => setSettings({ ...settings, defaultMaxRamMb: Number(e.target.value) || 4096 }),
                title: "\u6700\u5927\u5185\u5B58 MB"
              }
            )
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dgs-row", style: { cursor: "pointer" }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "input",
          {
            type: "checkbox",
            checked: settings.requireApproval,
            onChange: (e) => setSettings({ ...settings, requireApproval: e.target.checked })
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "AI \u6267\u884C\u5EFA\u670D / \u542F\u505C\u7B49\u53D8\u66F4\u64CD\u4F5C\u65F6\uFF0C\u5F3A\u5236\u5F39\u51FA DSH \u539F\u751F\u5BA1\u6279\u786E\u8BA4\uFF08\u63A8\u8350\u5F00\u542F\uFF09" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", { className: "dgs-row", style: { cursor: "pointer" }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
          "input",
          {
            type: "checkbox",
            checked: settings.autoCheckUpdate,
            onChange: (e) => setSettings({ ...settings, autoCheckUpdate: e.target.checked })
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "\u6253\u5F00\u63D2\u4EF6\u9875\u65F6\u81EA\u52A8\u68C0\u67E5 GitHub \u65B0\u7248\u672C" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "submit", className: "dgs-btn primary", disabled: saving, children: saving ? "\u4FDD\u5B58\u4E2D..." : "\u4FDD\u5B58\u8BBE\u7F6E" }),
        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "dgs-btn", onClick: () => void loadSettings(), children: "\u91CD\u65B0\u52A0\u8F7D" })
      ] })
    ] }),
    status ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-card", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-head", style: { marginBottom: 0 }, children: [
        /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: status.source === "error" ? `\u66F4\u65B0\u68C0\u67E5\u5931\u8D25\uFF1A${status.error ?? "\u7F51\u7EDC\u9519\u8BEF"}` : status.updateAvailable && status.latestVersion ? `\u53D1\u73B0\u65B0\u7248\u672C v${status.latestVersion}` : `\u5DF2\u662F\u6700\u65B0\u7248\u672C\uFF08v${status.currentVersion}\uFF09` }),
          status.latestCommit ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "dgs-muted", children: [
            "\u6700\u65B0\u63A8\u9001\uFF1A",
            status.latestCommit,
            status.latestCommitMessage ? ` (${status.latestCommitMessage})` : ""
          ] }) : null
        ] }),
        status.updateAvailable && status.canSelfUpdate && status.latestVersion ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", { type: "button", className: "dgs-btn primary", disabled: updating, onClick: () => void triggerUpdate(), children: updating ? "\u66F4\u65B0\u4E2D..." : `\u4E00\u952E\u66F4\u65B0\u5230 v${status.latestVersion}` }) : null
      ] }),
      updateMsg ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "dgs-muted", style: { marginTop: 6 }, children: updateMsg }) : null
    ] }) : null
  ] });
}
var name = "dsh-ai-game-server-client";
var inject = ["sidebarRightTabs", "slots"];
function apply(ctx) {
  const PLUGIN_ID = "dsh-ai-game-server";
  if (ctx.inject) {
    ctx.inject(["layout"], (scopedCtx) => {
      if (typeof scopedCtx.layout?.selectPanel === "function") {
        sharedLayoutSelectPanel = (id) => scopedCtx.layout?.selectPanel?.(id);
        scopedCtx.effect(() => () => {
          sharedLayoutSelectPanel = void 0;
        });
      }
    });
  }
  ctx.effect(
    () => ctx.slots.inject(
      "sidebar.workspaces.header.action",
      () => ctx.slots.register(
        {
          name: "sidebar.workspaces.header.action",
          id: `${PLUGIN_ID}-secondary-menu`,
          order: 10
        },
        WorkspaceSecondaryMenuAction
      )
    ),
    "dsh-ai-game-server:workspace-secondary-menu"
  );
  ctx.effect(
    () => ctx.slots.inject(
      "sidebar.panellist",
      () => ctx.slots.register(
        {
          name: "sidebar.panellist",
          id: PLUGIN_ID,
          order: 45,
          label: "\u6E38\u620F\u670D\u52A1\u5668"
        },
        ServerGlyph
      )
    ),
    "dsh-ai-game-server:sidebar-nav"
  );
  ctx.effect(
    () => ctx.slots.inject(
      "main",
      () => ctx.slots.register(
        {
          name: "main",
          key: PLUGIN_ID
        },
        GameServerWorkbenchPage
      )
    ),
    "dsh-ai-game-server:main-workbench"
  );
  ctx.effect(
    () => ctx.slots.inject(
      "settings.section",
      () => ctx.slots.register(
        {
          name: "settings.section",
          id: PLUGIN_ID,
          order: 80,
          label: () => "\u6E38\u620F\u670D\u52A1\u5668",
          icon: ServerGlyph
        },
        GameServerSettingsSection
      )
    ),
    "dsh-ai-game-server:settings-section"
  );
  ctx.effect(
    () => ctx.sidebarRightTabs.register({
      id: PLUGIN_ID,
      kind: "game-server",
      priority: "extension",
      title: () => "\u6E38\u620F\u670D\u52A1\u5668",
      guide: [
        {
          id: "game-server",
          order: 45,
          title: () => "\u6E38\u620F\u670D\u52A1\u5668",
          description: () => "\u7BA1\u7406 Minecraft \u591A\u6838\u5FC3\u670D\u52A1\u7AEF\u3001\u73AF\u5883\u68C0\u6D4B\u4E0E\u5B9E\u65F6\u65E5\u5FD7",
          icon: ServerGlyph
        }
      ]
    }),
    "dsh-ai-game-server:tab-type"
  );
  ctx.effect(
    () => ctx.slots.inject(
      "sidebar.right.pane.tab",
      () => ctx.slots.register(
        {
          name: "sidebar.right.pane.tab",
          key: PLUGIN_ID
        },
        GameServerPanel
      )
    ),
    "dsh-ai-game-server:tab-body"
  );
  ctx.effect(
    () => ctx.slots.inject(
      "plugins.detail.badge",
      () => ctx.slots.register(
        {
          name: "plugins.detail.badge",
          id: "dsh-ai-game-server-update-badge"
        },
        PluginDetailUpdateBadge
      )
    ),
    "dsh-ai-game-server:detail-badge"
  );
  ctx.effect(
    () => ctx.slots.inject(
      "plugins.detail.actions",
      () => ctx.slots.register(
        {
          name: "plugins.detail.actions",
          id: "dsh-ai-game-server-update-action"
        },
        PluginDetailUpdateAction
      )
    ),
    "dsh-ai-game-server:detail-actions"
  );
  ctx.effect(
    () => ctx.slots.inject(
      "plugins.detail.section",
      () => ctx.slots.register(
        {
          name: "plugins.detail.section",
          id: "dsh-ai-game-server-version-section"
        },
        PluginDetailVersionSection
      )
    ),
    "dsh-ai-game-server:detail-section"
  );
}
var client_default = { name, inject, apply };

    return module.exports;
  }
});
