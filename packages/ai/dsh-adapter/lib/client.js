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

// packages/ai/dsh-adapter/src/client/index.ts
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  default: () => index_default,
  inject: () => inject,
  name: () => name
});
module.exports = __toCommonJS(index_exports);

// packages/ai/dsh-adapter/src/client/icons/Icons.tsx
var import_jsx_runtime = require("react/jsx-runtime");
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
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
      "path",
      {
        d: "M10.5 7.5H14.5M10.5 10.5H14.5M10.5 13.5H13",
        stroke: "currentColor",
        strokeWidth: "1.3",
        strokeLinecap: "round"
      }
    )
  ] });
}

// packages/ai/dsh-adapter/src/client/settings/GameServerSettings.tsx
var import_react2 = require("react");

// packages/ai/dsh-adapter/src/client/updates/use-plugin-update.ts
var import_react = require("react");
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

// packages/ai/dsh-adapter/src/client/settings/GameServerSettings.module.css
if (typeof document !== "undefined" && !document.querySelector('style[data-plugin-css="dsh-ai-game-server/packages/ai/dsh-adapter/src/client/settings/GameServerSettings.module.css"]')) {
  const style = document.createElement("style");
  style.dataset.plugin = "dsh-ai-game-server";
  style.dataset.pluginCss = "dsh-ai-game-server/packages/ai/dsh-adapter/src/client/settings/GameServerSettings.module.css";
  style.textContent = ".dgs-GameServerSettings-settings-066d6e {\n  display: flex;\n  flex-direction: column;\n  gap: 14px;\n  color: var(--dsw-alias-label-primary, #e6edf5);\n  font-size: 13px;\n}\n\n.dgs-GameServerSettings-head-066d6e {\n  display: flex;\n  justify-content: space-between;\n  align-items: center;\n  gap: 8px;\n}\n\n.dgs-GameServerSettings-title-066d6e {\n  font-weight: 600;\n  font-size: 16px;\n  margin: 0;\n}\n\n.dgs-GameServerSettings-muted-066d6e {\n  color: var(--dsw-alias-label-secondary, #8fa0b5);\n  font-size: 12px;\n}\n\n.dgs-GameServerSettings-card-066d6e {\n  background: var(--dsw-alias-bg-layer-1, rgba(128, 128, 128, 0.08));\n  border: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.22));\n  border-radius: 10px;\n  padding: 12px;\n}\n\n.dgs-GameServerSettings-form-066d6e {\n  display: flex;\n  flex-direction: column;\n  gap: 12px;\n}\n\n.dgs-GameServerSettings-field-066d6e {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n}\n\n.dgs-GameServerSettings-label-066d6e {\n  font-size: 12px;\n  color: var(--dsw-alias-label-secondary, #8fa0b5);\n}\n\n.dgs-GameServerSettings-grid-066d6e {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  gap: 8px;\n}\n\n.dgs-GameServerSettings-row-066d6e {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 6px;\n  align-items: center;\n}\n\n.dgs-GameServerSettings-ramRow-066d6e {\n  display: flex;\n  flex-wrap: nowrap;\n  gap: 6px;\n  align-items: center;\n}\n\n.dgs-GameServerSettings-checkboxRow-066d6e {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  cursor: pointer;\n}\n\n.dgs-GameServerSettings-input-066d6e {\n  padding: 6px 8px;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.3));\n  background: transparent;\n  color: inherit;\n  font-size: 12px;\n  width: 100%;\n  box-sizing: border-box;\n}\n\n.dgs-GameServerSettings-btn-066d6e {\n  padding: 5px 10px;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.3));\n  background: transparent;\n  color: inherit;\n  cursor: pointer;\n  font-size: 12px;\n}\n\n.dgs-GameServerSettings-btn-066d6e:hover:not(:disabled) {\n  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.16));\n}\n\n.dgs-GameServerSettings-btn-066d6e:disabled {\n  opacity: 0.5;\n  cursor: not-allowed;\n}\n\n.dgs-GameServerSettings-btnPrimary-066d6e {\n  background: rgba(59, 130, 246, 0.22);\n  border-color: rgba(59, 130, 246, 0.55);\n}\n\n.dgs-GameServerSettings-btnPrimary-066d6e:hover:not(:disabled) {\n  background: rgba(59, 130, 246, 0.34);\n}\n\n.dgs-GameServerSettings-banner-066d6e {\n  padding: 8px 10px;\n  border-radius: 8px;\n  font-size: 12px;\n}\n\n.dgs-GameServerSettings-bannerOk-066d6e {\n  background: rgba(34, 197, 94, 0.14);\n  border: 1px solid rgba(34, 197, 94, 0.45);\n}\n\n.dgs-GameServerSettings-bannerErr-066d6e {\n  background: rgba(239, 68, 68, 0.14);\n  border: 1px solid rgba(239, 68, 68, 0.45);\n}\n\n.dgs-GameServerSettings-updateMsg-066d6e {\n  margin-top: 6px;\n}\n";
  document.head.appendChild(style);
}
var GameServerSettings_default = { "settings": "dgs-GameServerSettings-settings-066d6e", "head": "dgs-GameServerSettings-head-066d6e", "title": "dgs-GameServerSettings-title-066d6e", "muted": "dgs-GameServerSettings-muted-066d6e", "card": "dgs-GameServerSettings-card-066d6e", "form": "dgs-GameServerSettings-form-066d6e", "field": "dgs-GameServerSettings-field-066d6e", "label": "dgs-GameServerSettings-label-066d6e", "grid": "dgs-GameServerSettings-grid-066d6e", "row": "dgs-GameServerSettings-row-066d6e", "ramRow": "dgs-GameServerSettings-ramRow-066d6e", "checkboxRow": "dgs-GameServerSettings-checkboxRow-066d6e", "input": "dgs-GameServerSettings-input-066d6e", "btn": "dgs-GameServerSettings-btn-066d6e", "btnPrimary": "dgs-GameServerSettings-btnPrimary-066d6e", "banner": "dgs-GameServerSettings-banner-066d6e", "bannerOk": "dgs-GameServerSettings-bannerOk-066d6e", "bannerErr": "dgs-GameServerSettings-bannerErr-066d6e", "updateMsg": "dgs-GameServerSettings-updateMsg-066d6e" };

// packages/ai/dsh-adapter/src/client/settings/GameServerSettings.tsx
var import_jsx_runtime2 = require("react/jsx-runtime");
function GameServerSettings() {
  const [settings, setSettings] = (0, import_react2.useState)(null);
  const [settingsFile, setSettingsFile] = (0, import_react2.useState)("");
  const [pluginVersion, setPluginVersion] = (0, import_react2.useState)("");
  const [saving, setSaving] = (0, import_react2.useState)(false);
  const [notice, setNotice] = (0, import_react2.useState)(null);
  const { status, checking, updating, updateMsg, check, triggerUpdate } = usePluginUpdateStatus();
  const loadSettings = (0, import_react2.useCallback)(async () => {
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
  (0, import_react2.useEffect)(() => {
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
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: GameServerSettings_default.settings, children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: GameServerSettings_default.head, children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("h3", { className: GameServerSettings_default.title, children: "\u6E38\u620F\u670D\u52A1\u5668\u8BBE\u7F6E" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: GameServerSettings_default.muted, children: [
          "\u5F53\u524D\u63D2\u4EF6\u7248\u672C\uFF1A",
          pluginVersion ? `v${pluginVersion}` : "\u8BFB\u53D6\u4E2D...",
          settingsFile ? ` \xB7 \u914D\u7F6E\u6587\u4EF6\uFF1A${settingsFile}` : ""
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: GameServerSettings_default.btn, disabled: checking, onClick: () => void check(true), children: checking ? "\u68C0\u67E5\u4E2D..." : "\u68C0\u67E5\u66F4\u65B0" })
    ] }),
    notice ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: `${GameServerSettings_default.banner} ${notice.kind === "ok" ? GameServerSettings_default.bannerOk : GameServerSettings_default.bannerErr}`, children: notice.text }) : null,
    !settings ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: GameServerSettings_default.card, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: GameServerSettings_default.muted, children: "\u6B63\u5728\u52A0\u8F7D\u6E38\u620F\u670D\u52A1\u5668\u914D\u7F6E..." }) }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("form", { className: `${GameServerSettings_default.card} ${GameServerSettings_default.form}`, onSubmit: onSave, children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: GameServerSettings_default.field, children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("label", { className: GameServerSettings_default.label, children: "\u5B9E\u4F8B\u5B58\u50A8\u76EE\u5F55\uFF08instancesDir\uFF09" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "input",
          {
            className: GameServerSettings_default.input,
            value: settings.instancesDir,
            onChange: (e) => setSettings({ ...settings, instancesDir: e.target.value }),
            placeholder: "\u4F8B\u5982 C:\\Users\\...\\game-servers"
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: GameServerSettings_default.grid, children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: GameServerSettings_default.field, children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("label", { className: GameServerSettings_default.label, children: "\u9ED8\u8BA4\u670D\u52A1\u7AEF\u6838\u5FC3" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
            "select",
            {
              className: GameServerSettings_default.input,
              value: settings.defaultCore,
              onChange: (e) => setSettings({ ...settings, defaultCore: e.target.value }),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "paper", children: "Paper\uFF08\u63D2\u4EF6\u7AEF \xB7 \u5DF2\u5B9E\u73B0\uFF09" }),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "vanilla", children: "Vanilla\uFF08\u539F\u7248\u7AEF \xB7 \u5DF2\u63A5\u5165\uFF0C\u5F85\u5B9E\u6D4B\uFF09" }),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "purpur", children: "Purpur\uFF08\u63D2\u4EF6\u7AEF\uFF09" }),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "fabric", children: "Fabric\uFF08\u6A21\u7EC4\u7AEF\uFF09" }),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "neoforge", children: "NeoForge\uFF08\u6A21\u7EC4\u7AEF\uFF09" }),
                /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("option", { value: "velocity", children: "Velocity\uFF08\u7FA4\u7EC4\u7AEF\uFF09" })
              ]
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: GameServerSettings_default.field, children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("label", { className: GameServerSettings_default.label, children: "\u9ED8\u8BA4 Minecraft \u7248\u672C" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "input",
            {
              className: GameServerSettings_default.input,
              value: settings.defaultMinecraftVersion,
              onChange: (e) => setSettings({ ...settings, defaultMinecraftVersion: e.target.value }),
              placeholder: "1.21.4"
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: GameServerSettings_default.field, children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("label", { className: GameServerSettings_default.label, children: "\u9ED8\u8BA4\u6E38\u620F\u7AEF\u53E3" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
            "input",
            {
              className: GameServerSettings_default.input,
              type: "number",
              value: settings.defaultPort,
              onChange: (e) => setSettings({ ...settings, defaultPort: Number(e.target.value) || 25565 })
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: GameServerSettings_default.field, children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("label", { className: GameServerSettings_default.label, children: "\u9ED8\u8BA4\u5185\u5B58\u533A\u95F4\uFF08MB\uFF09" }),
          /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: GameServerSettings_default.ramRow, children: [
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
              "input",
              {
                className: GameServerSettings_default.input,
                type: "number",
                value: settings.defaultMinRamMb,
                onChange: (e) => setSettings({ ...settings, defaultMinRamMb: Number(e.target.value) || 1024 }),
                title: "\u6700\u5C0F\u5185\u5B58 MB"
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: GameServerSettings_default.muted, children: "~" }),
            /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
              "input",
              {
                className: GameServerSettings_default.input,
                type: "number",
                value: settings.defaultMaxRamMb,
                onChange: (e) => setSettings({ ...settings, defaultMaxRamMb: Number(e.target.value) || 4096 }),
                title: "\u6700\u5927\u5185\u5B58 MB"
              }
            )
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: GameServerSettings_default.checkboxRow, children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "input",
          {
            type: "checkbox",
            checked: settings.requireApproval,
            onChange: (e) => setSettings({ ...settings, requireApproval: e.target.checked })
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "AI \u6267\u884C\u5EFA\u670D / \u542F\u505C\u7B49\u53D8\u66F4\u64CD\u4F5C\u65F6\uFF0C\u5F3A\u5236\u5F39\u51FA DSH \u539F\u751F\u5BA1\u6279\u786E\u8BA4\uFF08\u63A8\u8350\u5F00\u542F\uFF09" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("label", { className: GameServerSettings_default.checkboxRow, children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "input",
          {
            type: "checkbox",
            checked: settings.autoCheckUpdate,
            onChange: (e) => setSettings({ ...settings, autoCheckUpdate: e.target.checked })
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { children: "\u6253\u5F00\u63D2\u4EF6\u9875\u65F6\u81EA\u52A8\u68C0\u67E5 GitHub \u65B0\u7248\u672C" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: GameServerSettings_default.row, children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "submit", className: `${GameServerSettings_default.btn} ${GameServerSettings_default.btnPrimary}`, disabled: saving, children: saving ? "\u4FDD\u5B58\u4E2D..." : "\u4FDD\u5B58\u8BBE\u7F6E" }),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("button", { type: "button", className: GameServerSettings_default.btn, onClick: () => void loadSettings(), children: "\u91CD\u65B0\u52A0\u8F7D" })
      ] })
    ] }),
    status ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: GameServerSettings_default.card, children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: GameServerSettings_default.head, children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("strong", { children: status.source === "error" ? `\u66F4\u65B0\u68C0\u67E5\u5931\u8D25\uFF1A${status.error ?? "\u7F51\u7EDC\u9519\u8BEF"}` : status.updateAvailable && status.latestVersion ? `\u53D1\u73B0\u65B0\u7248\u672C v${status.latestVersion}` : `\u5DF2\u662F\u6700\u65B0\u7248\u672C\uFF08v${status.currentVersion}\uFF09` }),
          status.latestCommit ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: GameServerSettings_default.muted, children: [
            "\u6700\u65B0\u63A8\u9001\uFF1A",
            status.latestCommit,
            status.latestCommitMessage ? ` (${status.latestCommitMessage})` : ""
          ] }) : null
        ] }),
        status.updateAvailable && status.canSelfUpdate && status.latestVersion ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "button",
          {
            type: "button",
            className: `${GameServerSettings_default.btn} ${GameServerSettings_default.btnPrimary}`,
            disabled: updating,
            onClick: () => void triggerUpdate(),
            children: updating ? "\u66F4\u65B0\u4E2D..." : `\u4E00\u952E\u66F4\u65B0\u5230 v${status.latestVersion}`
          }
        ) : null
      ] }),
      updateMsg ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("div", { className: `${GameServerSettings_default.muted} ${GameServerSettings_default.updateMsg}`, children: updateMsg }) : null
    ] }) : null
  ] });
}

// packages/ai/dsh-adapter/src/client/sidebar/WorkspaceSecondaryMenu.tsx
var import_react3 = require("react");

// packages/ai/dsh-adapter/src/client/sidebar/menu-directory.ts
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
var layoutSelectPanelFn;
function setLayoutSelectPanel(fn) {
  layoutSelectPanelFn = fn;
}
function selectMainPanel(panelId) {
  try {
    layoutSelectPanelFn?.(panelId);
  } catch {
  }
}

// packages/ai/dsh-adapter/src/client/sidebar/WorkspaceSecondaryMenu.module.css
if (typeof document !== "undefined" && !document.querySelector('style[data-plugin-css="dsh-ai-game-server/packages/ai/dsh-adapter/src/client/sidebar/WorkspaceSecondaryMenu.module.css"]')) {
  const style = document.createElement("style");
  style.dataset.plugin = "dsh-ai-game-server";
  style.dataset.pluginCss = "dsh-ai-game-server/packages/ai/dsh-adapter/src/client/sidebar/WorkspaceSecondaryMenu.module.css";
  style.textContent = ".dgs-WorkspaceSecondaryMenu-trigger-7c3f21 {\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  width: 24px;\n  height: 24px;\n  padding: 0;\n  border: 0;\n  border-radius: 6px;\n  background: transparent;\n  color: var(--dsw-alias-label-secondary, #8fa0b5);\n  cursor: pointer;\n}\n\n.dgs-WorkspaceSecondaryMenu-trigger-7c3f21:hover,\n.dgs-WorkspaceSecondaryMenu-triggerActive-7c3f21 {\n  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.18));\n  color: var(--dsw-alias-label-primary, #e6edf5);\n}\n\n.dgs-WorkspaceSecondaryMenu-drawer-7c3f21 {\n  position: fixed;\n  top: 44px;\n  left: 260px;\n  bottom: 12px;\n  width: 244px;\n  z-index: 60;\n  display: flex;\n  flex-direction: column;\n  background: var(--dsw-alias-bg-layer-1, #181a1f);\n  border: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.26));\n  border-radius: 12px;\n  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.42);\n  color: var(--dsw-alias-label-primary, #e6edf5);\n  overflow: hidden;\n  font-size: 13px;\n}\n\n.dgs-WorkspaceSecondaryMenu-head-7c3f21 {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  padding: 12px 14px;\n  border-bottom: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.18));\n}\n\n.dgs-WorkspaceSecondaryMenu-headTitle-7c3f21 {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n}\n\n.dgs-WorkspaceSecondaryMenu-body-7c3f21 {\n  flex: 1;\n  overflow-y: auto;\n  padding: 10px 8px;\n  display: flex;\n  flex-direction: column;\n  gap: 12px;\n}\n\n.dgs-WorkspaceSecondaryMenu-groupTitle-7c3f21 {\n  padding: 0 8px 4px;\n  font-size: 11px;\n  font-weight: 600;\n  color: var(--dsw-alias-label-secondary, #8fa0b5);\n  letter-spacing: 0.03em;\n}\n\n.dgs-WorkspaceSecondaryMenu-groupList-7c3f21 {\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n}\n\n.dgs-WorkspaceSecondaryMenu-item-7c3f21 {\n  width: 100%;\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  padding: 7px 10px;\n  border: 0;\n  border-radius: 8px;\n  background: transparent;\n  color: inherit;\n  cursor: pointer;\n  font-size: 12.5px;\n  text-align: left;\n}\n\n.dgs-WorkspaceSecondaryMenu-item-7c3f21:hover {\n  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.16));\n}\n\n.dgs-WorkspaceSecondaryMenu-itemActive-7c3f21 {\n  background: rgba(59, 130, 246, 0.18);\n  color: #93c5fd;\n}\n\n.dgs-WorkspaceSecondaryMenu-tag-7c3f21 {\n  font-size: 10px;\n  padding: 1px 6px;\n  border-radius: 999px;\n  border: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.28));\n  color: var(--dsw-alias-label-secondary, #8fa0b5);\n}\n\n.dgs-WorkspaceSecondaryMenu-hint-7c3f21 {\n  padding: 6px 8px;\n  border-top: 1px solid rgba(128, 128, 128, 0.18);\n  color: var(--dsw-alias-label-secondary, #8fa0b5);\n  font-size: 12px;\n}\n";
  document.head.appendChild(style);
}
var WorkspaceSecondaryMenu_default = { "trigger": "dgs-WorkspaceSecondaryMenu-trigger-7c3f21", "triggerActive": "dgs-WorkspaceSecondaryMenu-triggerActive-7c3f21", "drawer": "dgs-WorkspaceSecondaryMenu-drawer-7c3f21", "head": "dgs-WorkspaceSecondaryMenu-head-7c3f21", "headTitle": "dgs-WorkspaceSecondaryMenu-headTitle-7c3f21", "body": "dgs-WorkspaceSecondaryMenu-body-7c3f21", "groupTitle": "dgs-WorkspaceSecondaryMenu-groupTitle-7c3f21", "groupList": "dgs-WorkspaceSecondaryMenu-groupList-7c3f21", "item": "dgs-WorkspaceSecondaryMenu-item-7c3f21", "itemActive": "dgs-WorkspaceSecondaryMenu-itemActive-7c3f21", "tag": "dgs-WorkspaceSecondaryMenu-tag-7c3f21", "hint": "dgs-WorkspaceSecondaryMenu-hint-7c3f21" };

// packages/ai/dsh-adapter/src/client/sidebar/WorkspaceSecondaryMenu.tsx
var import_jsx_runtime3 = require("react/jsx-runtime");
function WorkspaceSecondaryMenu() {
  const [open, setOpen] = (0, import_react3.useState)(false);
  const [activeId, setActiveId] = (0, import_react3.useState)("instances");
  const [hint, setHint] = (0, import_react3.useState)("");
  (0, import_react3.useEffect)(() => {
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
    selectMainPanel("dsh-ai-game-server");
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("dgs:navigate", { detail: { section: item.section ?? item.id } }));
    }
    setOpen(false);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
      "button",
      {
        type: "button",
        className: `${WorkspaceSecondaryMenu_default.trigger}${open ? ` ${WorkspaceSecondaryMenu_default.triggerActive}` : ""}`,
        title: "\u5DE6\u4E8C\u4F1A\u8BDD\u83DC\u5355\u76EE\u5F55\uFF08\u6E38\u620F\u670D\u52A1\u5668\uFF09",
        "aria-label": "\u5DE6\u4E8C\u4F1A\u8BDD\u83DC\u5355\u76EE\u5F55",
        "aria-expanded": open,
        onClick: () => setOpen((v) => !v),
        children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(SubnavMenuGlyph, {})
      }
    ),
    open ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("aside", { className: WorkspaceSecondaryMenu_default.drawer, "aria-label": "\u5DE6\u4E8C\u83DC\u5355\u76EE\u5F55", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: WorkspaceSecondaryMenu_default.head, children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: WorkspaceSecondaryMenu_default.headTitle, children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(ServerGlyph, { size: 16 }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: "\u529F\u80FD\u83DC\u5355\u76EE\u5F55" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { type: "button", className: WorkspaceSecondaryMenu_default.trigger, title: "\u6536\u8D77\u76EE\u5F55 (Esc)", onClick: () => setOpen(false), children: "\u2715" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: WorkspaceSecondaryMenu_default.body, children: [
        SECONDARY_MENU_DIRECTORY.map((group) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: WorkspaceSecondaryMenu_default.groupTitle, children: group.title }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: WorkspaceSecondaryMenu_default.groupList, children: group.items.map((item) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
            "button",
            {
              type: "button",
              className: `${WorkspaceSecondaryMenu_default.item}${activeId === item.id ? ` ${WorkspaceSecondaryMenu_default.itemActive}` : ""}`,
              onClick: () => onSelectItem(item),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: item.label }),
                item.badge ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: WorkspaceSecondaryMenu_default.tag, children: item.badge }) : null
              ]
            },
            item.id
          )) })
        ] }, group.title)),
        hint ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: WorkspaceSecondaryMenu_default.hint, children: hint }) : null
      ] })
    ] }) : null
  ] });
}

// packages/ai/dsh-adapter/src/client/updates/UpdateStatus.module.css
if (typeof document !== "undefined" && !document.querySelector('style[data-plugin-css="dsh-ai-game-server/packages/ai/dsh-adapter/src/client/updates/UpdateStatus.module.css"]')) {
  const style = document.createElement("style");
  style.dataset.plugin = "dsh-ai-game-server";
  style.dataset.pluginCss = "dsh-ai-game-server/packages/ai/dsh-adapter/src/client/updates/UpdateStatus.module.css";
  style.textContent = ".dgs-UpdateStatus-section-dcf2e7 {\n  margin-top: 16px;\n}\n\n.dgs-UpdateStatus-card-dcf2e7 {\n  background: var(--dsw-alias-bg-layer-1, rgba(128, 128, 128, 0.08));\n  border: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.22));\n  border-radius: 10px;\n  padding: 12px;\n}\n\n.dgs-UpdateStatus-head-dcf2e7 {\n  display: flex;\n  justify-content: space-between;\n  align-items: center;\n  gap: 8px;\n  margin-bottom: 8px;\n}\n\n.dgs-UpdateStatus-headCompact-dcf2e7 {\n  display: flex;\n  justify-content: space-between;\n  align-items: center;\n  gap: 8px;\n}\n\n.dgs-UpdateStatus-row-dcf2e7 {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 6px;\n  align-items: center;\n}\n\n.dgs-UpdateStatus-stack-dcf2e7 {\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n}\n\n.dgs-UpdateStatus-title-dcf2e7 {\n  font-weight: 600;\n  font-size: 13px;\n}\n\n.dgs-UpdateStatus-muted-dcf2e7 {\n  color: var(--dsw-alias-label-secondary, #8fa0b5);\n  font-size: 12px;\n}\n\n.dgs-UpdateStatus-okText-dcf2e7 {\n  color: #22c55e;\n}\n\n.dgs-UpdateStatus-warnText-dcf2e7 {\n  color: #f59e0b;\n}\n\n.dgs-UpdateStatus-btn-dcf2e7 {\n  padding: 5px 10px;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.3));\n  background: transparent;\n  color: inherit;\n  cursor: pointer;\n  font-size: 12px;\n  text-decoration: none;\n}\n\n.dgs-UpdateStatus-btn-dcf2e7:hover:not(:disabled) {\n  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.16));\n}\n\n.dgs-UpdateStatus-btn-dcf2e7:disabled {\n  opacity: 0.5;\n  cursor: not-allowed;\n}\n\n.dgs-UpdateStatus-btnPrimary-dcf2e7 {\n  background: rgba(59, 130, 246, 0.22);\n  border-color: rgba(59, 130, 246, 0.55);\n}\n\n.dgs-UpdateStatus-btnPrimary-dcf2e7:hover:not(:disabled) {\n  background: rgba(59, 130, 246, 0.34);\n}\n\n.dgs-UpdateStatus-chip-dcf2e7 {\n  padding: 4px 8px;\n  border-radius: 999px;\n  font-size: 11px;\n  border: 1px solid #22c55e;\n  margin-left: 8px;\n}\n\n.dgs-UpdateStatus-actionWrap-dcf2e7 {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  margin-right: 8px;\n}\n";
  document.head.appendChild(style);
}
var UpdateStatus_default = { "section": "dgs-UpdateStatus-section-dcf2e7", "card": "dgs-UpdateStatus-card-dcf2e7", "head": "dgs-UpdateStatus-head-dcf2e7", "headCompact": "dgs-UpdateStatus-headCompact-dcf2e7", "row": "dgs-UpdateStatus-row-dcf2e7", "stack": "dgs-UpdateStatus-stack-dcf2e7", "title": "dgs-UpdateStatus-title-dcf2e7", "muted": "dgs-UpdateStatus-muted-dcf2e7", "okText": "dgs-UpdateStatus-okText-dcf2e7", "warnText": "dgs-UpdateStatus-warnText-dcf2e7", "btn": "dgs-UpdateStatus-btn-dcf2e7", "btnPrimary": "dgs-UpdateStatus-btnPrimary-dcf2e7", "chip": "dgs-UpdateStatus-chip-dcf2e7", "actionWrap": "dgs-UpdateStatus-actionWrap-dcf2e7" };

// packages/ai/dsh-adapter/src/client/updates/PluginDetailUpdateAction.tsx
var import_jsx_runtime4 = require("react/jsx-runtime");
function PluginDetailUpdateAction({ subject }) {
  const { status: rawStatus, updating, updateMsg, triggerUpdate } = usePluginUpdateStatus();
  const status = resolveEffectiveStatus(rawStatus, subject);
  if (!isOwnBundleSubject(subject) || !status?.updateAvailable || !status.latestVersion || !status.canSelfUpdate) {
    return null;
  }
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { className: UpdateStatus_default.actionWrap, children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
      "button",
      {
        type: "button",
        className: `${UpdateStatus_default.btn} ${UpdateStatus_default.btnPrimary}`,
        disabled: updating,
        onClick: () => void triggerUpdate(),
        children: updating ? "\u66F4\u65B0\u4E2D..." : `\u66F4\u65B0\u5230 v${status.latestVersion}`
      }
    ),
    updateMsg ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: `${UpdateStatus_default.muted} ${updateMsg.startsWith("\u2714") ? UpdateStatus_default.okText : UpdateStatus_default.warnText}`, children: updateMsg }) : null
  ] });
}

// packages/ai/dsh-adapter/src/client/updates/PluginDetailUpdateBadge.tsx
var import_jsx_runtime5 = require("react/jsx-runtime");
function PluginDetailUpdateBadge({ subject }) {
  const { status: rawStatus } = usePluginUpdateStatus();
  const status = resolveEffectiveStatus(rawStatus, subject);
  if (!isOwnBundleSubject(subject) || !status?.updateAvailable || !status.latestVersion) {
    return null;
  }
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { className: UpdateStatus_default.chip, children: [
    "\u53EF\u66F4\u65B0\u5230 v",
    status.latestVersion
  ] });
}

// packages/ai/dsh-adapter/src/client/updates/PluginDetailVersionSection.tsx
var import_react4 = require("react");
var import_jsx_runtime6 = require("react/jsx-runtime");
function PluginDetailVersionSection({ subject }) {
  const { status: rawStatus, checking, updating, updateMsg, check, triggerUpdate } = usePluginUpdateStatus();
  const status = resolveEffectiveStatus(rawStatus, subject);
  const [copied, setCopied] = (0, import_react4.useState)(false);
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
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: UpdateStatus_default.section, children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: UpdateStatus_default.head, children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: UpdateStatus_default.title, children: "\u7248\u672C\uFF08GitHub \u81EA\u52A8\u68C0\u67E5\uFF09" }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", className: UpdateStatus_default.btn, disabled: checking, onClick: () => void check(true), children: checking ? "\u68C0\u67E5\u4E2D..." : "\u91CD\u65B0\u68C0\u67E5" })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: UpdateStatus_default.card, children: !status ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: UpdateStatus_default.muted, children: "\u6B63\u5728\u68C0\u67E5 GitHub \u6700\u65B0\u7248\u672C..." }) : status.source === "error" ? /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: UpdateStatus_default.muted, children: [
      "\u68C0\u67E5\u5931\u8D25\uFF1A",
      status.error ?? "\u65E0\u6CD5\u8FDE\u63A5 GitHub",
      "\uFF08\u5F53\u524D\u7248\u672C v",
      status.currentVersion,
      "\uFF09"
    ] }) : status.updateAvailable && status.latestVersion ? /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: UpdateStatus_default.stack, children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: UpdateStatus_default.headCompact, children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("strong", { children: [
            "\u53EF\u66F4\u65B0\u5230 v",
            status.latestVersion
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: UpdateStatus_default.muted, children: [
            "\u5F53\u524D\u5DF2\u5B89\u88C5 v",
            status.currentVersion,
            " \xB7 \u68C0\u67E5\u4E8E ",
            hhmm,
            " \xB7 \u6765\u6E90 GitHub",
            status.latestCommit ? ` \xB7 \u6700\u65B0\u63A8\u9001 ${status.latestCommit}${status.latestCommitMessage ? ` (${status.latestCommitMessage})` : ""}` : ""
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: UpdateStatus_default.row, children: [
          status.canSelfUpdate ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
            "button",
            {
              type: "button",
              className: `${UpdateStatus_default.btn} ${UpdateStatus_default.btnPrimary}`,
              disabled: updating,
              onClick: () => void triggerUpdate(),
              children: updating ? "\u66F4\u65B0\u4E2D..." : `\u4E00\u952E\u66F4\u65B0\u5230 v${status.latestVersion}`
            }
          ) : null,
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", className: UpdateStatus_default.btn, onClick: () => void copyInstallUrl(), children: copied ? "\u5DF2\u590D\u5236\u5730\u5740" : "\u590D\u5236\u5B89\u88C5\u5730\u5740" }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("a", { className: UpdateStatus_default.btn, href: status.releaseUrl, target: "_blank", rel: "noreferrer", children: "\u67E5\u770B\u66F4\u65B0" })
        ] })
      ] }),
      updateMsg ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: `${UpdateStatus_default.muted} ${updateMsg.startsWith("\u2714") ? UpdateStatus_default.okText : UpdateStatus_default.warnText}`, children: updateMsg }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: UpdateStatus_default.muted, children: status.canSelfUpdate ? "\u70B9\u51FB\u300C\u4E00\u952E\u66F4\u65B0\u300D\u5C06\u901A\u8FC7 DSH pluginManager \u81EA\u52A8\u62C9\u53D6 GitHub \u6700\u65B0\u7248\u672C\uFF1B\u5982\u9047\u5F02\u5E38\u4E5F\u53EF\u5378\u8F7D\u540E\u7C98\u8D34\u4ED3\u5E93\u5730\u5740\u91CD\u88C5\u3002" : `\u66F4\u65B0\u65B9\u5F0F\uFF1A\u70B9\u51FB\u53F3\u4E0A\u89D2\u300C\u5378\u8F7D\u300D\u540E\uFF0C\u5728\u300C\u6DFB\u52A0\u63D2\u4EF6\u300D\u4E2D\u7C98\u8D34 ${status.installSpec} \u5373\u53EF\u5347\u7EA7\u5230\u6700\u65B0\u7248\u672C\u3002` })
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: UpdateStatus_default.headCompact, children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("strong", { className: UpdateStatus_default.okText, children: [
          "\u2714 \u5DF2\u662F\u6700\u65B0\u7248\u672C\uFF08v",
          status.currentVersion,
          "\uFF09"
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: UpdateStatus_default.muted, children: [
          "\u4E0A\u6B21\u68C0\u67E5\u4E8E ",
          hhmm,
          " \xB7 \u6765\u6E90 GitHub (",
          status.source === "github-release" ? "Release" : "main \u5206\u652F",
          status.latestVersion ? ` v${status.latestVersion}` : "",
          ")",
          status.latestCommit ? ` \xB7 \u6700\u65B0\u63A8\u9001 ${status.latestCommit}${status.latestCommitMessage ? ` (${status.latestCommitMessage})` : ""}` : ""
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("a", { className: UpdateStatus_default.btn, href: status.repoUrl, target: "_blank", rel: "noreferrer", children: "\u67E5\u770B\u4ED3\u5E93" })
    ] }) })
  ] });
}

// packages/ai/dsh-adapter/src/client/workbench/GameServerPanel.tsx
var import_react5 = require("react");

// packages/ai/dsh-adapter/src/client/workbench/GameServerPanel.module.css
if (typeof document !== "undefined" && !document.querySelector('style[data-plugin-css="dsh-ai-game-server/packages/ai/dsh-adapter/src/client/workbench/GameServerPanel.module.css"]')) {
  const style = document.createElement("style");
  style.dataset.plugin = "dsh-ai-game-server";
  style.dataset.pluginCss = "dsh-ai-game-server/packages/ai/dsh-adapter/src/client/workbench/GameServerPanel.module.css";
  style.textContent = ".dgs-GameServerPanel-wrap-914652 {\n  display: flex;\n  flex-direction: column;\n  gap: 12px;\n  height: 100%;\n  overflow-y: auto;\n  padding: 14px;\n  color: var(--dsw-alias-label-primary, #e6edf5);\n  font-size: 13px;\n  box-sizing: border-box;\n}\n\n.dgs-GameServerPanel-card-914652 {\n  background: var(--dsw-alias-bg-layer-1, rgba(128, 128, 128, 0.08));\n  border: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.22));\n  border-radius: 10px;\n  padding: 12px;\n}\n\n.dgs-GameServerPanel-head-914652 {\n  display: flex;\n  justify-content: space-between;\n  align-items: center;\n  gap: 8px;\n  margin-bottom: 8px;\n}\n\n.dgs-GameServerPanel-title-914652 {\n  font-weight: 600;\n  font-size: 14px;\n  margin: 0;\n}\n\n.dgs-GameServerPanel-muted-914652 {\n  color: var(--dsw-alias-label-secondary, #8fa0b5);\n  font-size: 12px;\n}\n\n.dgs-GameServerPanel-row-914652 {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 6px;\n  align-items: center;\n}\n\n.dgs-GameServerPanel-btn-914652 {\n  padding: 5px 10px;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.3));\n  background: transparent;\n  color: inherit;\n  cursor: pointer;\n  font-size: 12px;\n}\n\n.dgs-GameServerPanel-btn-914652:hover:not(:disabled) {\n  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.16));\n}\n\n.dgs-GameServerPanel-btn-914652:disabled {\n  opacity: 0.5;\n  cursor: not-allowed;\n}\n\n.dgs-GameServerPanel-btnPrimary-914652 {\n  background: rgba(59, 130, 246, 0.22);\n  border-color: rgba(59, 130, 246, 0.55);\n}\n\n.dgs-GameServerPanel-btnPrimary-914652:hover:not(:disabled) {\n  background: rgba(59, 130, 246, 0.34);\n}\n\n.dgs-GameServerPanel-input-914652 {\n  padding: 6px 8px;\n  border-radius: 6px;\n  border: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.3));\n  background: transparent;\n  color: inherit;\n  font-size: 12px;\n  width: 100%;\n  box-sizing: border-box;\n}\n\n.dgs-GameServerPanel-grid-914652 {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  gap: 8px;\n  margin-bottom: 8px;\n}\n\n.dgs-GameServerPanel-chip-914652 {\n  padding: 4px 8px;\n  border-radius: 999px;\n  font-size: 11px;\n  border: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.28));\n}\n\n.dgs-GameServerPanel-chipReady-914652 {\n  border-color: #22c55e;\n}\n\n.dgs-GameServerPanel-chipPlanned-914652 {\n  opacity: 0.6;\n}\n\n.dgs-GameServerPanel-banner-914652 {\n  padding: 8px 10px;\n  border-radius: 8px;\n  font-size: 12px;\n}\n\n.dgs-GameServerPanel-bannerOk-914652 {\n  background: rgba(34, 197, 94, 0.14);\n  border: 1px solid rgba(34, 197, 94, 0.45);\n}\n\n.dgs-GameServerPanel-bannerErr-914652 {\n  background: rgba(239, 68, 68, 0.14);\n  border: 1px solid rgba(239, 68, 68, 0.45);\n}\n\n.dgs-GameServerPanel-instanceList-914652 {\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n}\n\n.dgs-GameServerPanel-instanceCard-914652 {\n  background: var(--dsw-alias-bg-layer-1, rgba(128, 128, 128, 0.08));\n  border: 1px solid var(--dsw-alias-border-l3, rgba(128, 128, 128, 0.22));\n  border-radius: 10px;\n  padding: 10px;\n}\n\n.dgs-GameServerPanel-log-914652 {\n  margin: 0;\n  padding: 8px;\n  border-radius: 8px;\n  background: rgba(0, 0, 0, 0.22);\n  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;\n  font-size: 11px;\n  max-height: 220px;\n  overflow: auto;\n  white-space: pre-wrap;\n  word-break: break-word;\n}\n\n.dgs-GameServerPanel-eulaLabel-914652 {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  margin-bottom: 8px;\n  font-size: 12px;\n  cursor: pointer;\n}\n";
  document.head.appendChild(style);
}
var GameServerPanel_default = { "wrap": "dgs-GameServerPanel-wrap-914652", "card": "dgs-GameServerPanel-card-914652", "head": "dgs-GameServerPanel-head-914652", "title": "dgs-GameServerPanel-title-914652", "muted": "dgs-GameServerPanel-muted-914652", "row": "dgs-GameServerPanel-row-914652", "btn": "dgs-GameServerPanel-btn-914652", "btnPrimary": "dgs-GameServerPanel-btnPrimary-914652", "input": "dgs-GameServerPanel-input-914652", "grid": "dgs-GameServerPanel-grid-914652", "chip": "dgs-GameServerPanel-chip-914652", "chipReady": "dgs-GameServerPanel-chipReady-914652", "chipPlanned": "dgs-GameServerPanel-chipPlanned-914652", "banner": "dgs-GameServerPanel-banner-914652", "bannerOk": "dgs-GameServerPanel-bannerOk-914652", "bannerErr": "dgs-GameServerPanel-bannerErr-914652", "instanceList": "dgs-GameServerPanel-instanceList-914652", "instanceCard": "dgs-GameServerPanel-instanceCard-914652", "log": "dgs-GameServerPanel-log-914652", "eulaLabel": "dgs-GameServerPanel-eulaLabel-914652" };

// packages/ai/dsh-adapter/src/client/workbench/GameServerPanel.tsx
var import_jsx_runtime7 = require("react/jsx-runtime");
var CATEGORY_ZH = {
  vanilla: "\u539F\u7248\u7AEF",
  plugin: "\u63D2\u4EF6\u7AEF",
  modded: "\u6A21\u7EC4\u7AEF",
  hybrid: "\u6DF7\u5408\u7AEF",
  proxy: "\u7FA4\u7EC4\u7AEF"
};
function GameServerPanel() {
  const [state, setState] = (0, import_react5.useState)(null);
  const [instanceId, setInstanceId] = (0, import_react5.useState)("survival-main");
  const [core, setCore] = (0, import_react5.useState)("paper");
  const [version, setVersion] = (0, import_react5.useState)("1.21.4");
  const [port, setPort] = (0, import_react5.useState)(25565);
  const [maxRamMb, setMaxRamMb] = (0, import_react5.useState)(4096);
  const [eulaAccepted, setEulaAccepted] = (0, import_react5.useState)(false);
  const [busy, setBusy] = (0, import_react5.useState)(false);
  const [notice, setNotice] = (0, import_react5.useState)("");
  const [error, setError] = (0, import_react5.useState)("");
  const [selectedLogs, setSelectedLogs] = (0, import_react5.useState)([]);
  const { status: updateStatus, checking: checkingUpdate, check: checkUpdate } = usePluginUpdateStatus();
  const loadState = (0, import_react5.useCallback)(async () => {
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
  (0, import_react5.useEffect)(() => {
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
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: GameServerPanel_default.wrap, children: [
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: GameServerPanel_default.card, children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: GameServerPanel_default.head, children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("h3", { className: GameServerPanel_default.title, children: [
          "\u6E38\u620F\u670D\u52A1\u5668\u63A7\u5236\u9762\u677F",
          state?.pluginVersion ? ` v${state.pluginVersion}` : ""
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: GameServerPanel_default.row, children: [
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("button", { type: "button", className: GameServerPanel_default.btn, onClick: () => void checkUpdate(true), disabled: checkingUpdate, children: checkingUpdate ? "\u68C0\u67E5\u4E2D..." : "\u68C0\u67E5\u66F4\u65B0" }),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("button", { type: "button", className: GameServerPanel_default.btn, onClick: () => void loadState(), disabled: busy, children: "\u5237\u65B0" })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: GameServerPanel_default.muted, children: [
        "\u672C\u5730\u5B58\u50A8\u76EE\u5F55\uFF1A",
        state?.instancesDir ?? "\u52A0\u8F7D\u4E2D...",
        " \xB7 \u76F4\u63A5\u5728\u5DE6\u4FA7\u5BF9\u8BDD\u8BA9\u5927\u80A5\u9C7C\u67E5\u73AF\u5883\u3001\u5F00\u670D\u3001\u8BFB\u65E5\u5FD7\u6392\u969C"
      ] }),
      updateStatus?.updateAvailable && updateStatus.latestVersion ? /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: `${GameServerPanel_default.banner} ${GameServerPanel_default.bannerOk}`, style: { marginTop: 8 }, children: [
        "\u53D1\u73B0\u65B0\u7248\u672C ",
        /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("strong", { children: [
          "v",
          updateStatus.latestVersion
        ] }),
        "\uFF08\u5F53\u524D v",
        updateStatus.currentVersion,
        "\uFF09\xB7",
        " ",
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("a", { href: updateStatus.releaseUrl, target: "_blank", rel: "noreferrer", children: "\u67E5\u770B GitHub \u66F4\u65B0" })
      ] }) : null
    ] }),
    error ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: `${GameServerPanel_default.banner} ${GameServerPanel_default.bannerErr}`, children: error }) : null,
    notice ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: `${GameServerPanel_default.banner} ${GameServerPanel_default.bannerOk}`, children: notice }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: GameServerPanel_default.card, children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: GameServerPanel_default.head, children: /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("h3", { className: GameServerPanel_default.title, children: "Minecraft \u4E94\u5927\u7C7B\u6838\u5FC3" }) }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: GameServerPanel_default.row, children: (state?.cores ?? []).map((item) => /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(
        "span",
        {
          className: `${GameServerPanel_default.chip} ${item.implemented ? GameServerPanel_default.chipReady : GameServerPanel_default.chipPlanned}`,
          children: [
            item.name,
            " \xB7 ",
            CATEGORY_ZH[item.category] ?? item.category,
            item.implemented ? " \xB7 \u5DF2\u63A5\u5165\uFF0C\u5F85\u5B9E\u6D4B" : " (\u8BA1\u5212)"
          ]
        },
        item.id
      )) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: GameServerPanel_default.card, children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: GameServerPanel_default.head, children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("h3", { className: GameServerPanel_default.title, children: "\u521B\u5EFA\u672C\u5730\u5B9E\u4F8B" }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("button", { type: "button", className: GameServerPanel_default.btn, onClick: () => void handleCheckEnv(), disabled: busy, children: "\u68C0\u6D4B Java \u73AF\u5883" })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("form", { onSubmit: handleCreate, children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: GameServerPanel_default.grid, children: [
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
            "input",
            {
              className: GameServerPanel_default.input,
              value: instanceId,
              onChange: (e) => setInstanceId(e.target.value),
              placeholder: "\u5B9E\u4F8B ID\uFF08\u5982 survival-main\uFF09",
              required: true
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("select", { className: GameServerPanel_default.input, value: core, onChange: (e) => setCore(e.target.value), children: [
            (state?.cores ?? []).filter((item) => item.implemented).length === 0 && /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("option", { value: "paper", children: "Paper" }),
            (state?.cores ?? []).filter((item) => item.implemented).map((item) => /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("option", { value: item.id, children: [
              item.name,
              "\uFF08",
              CATEGORY_ZH[item.category] ?? item.category,
              " \xB7 \u5DF2\u63A5\u5165\uFF0C\u5F85\u5B9E\u6D4B\uFF09"
            ] }, item.id))
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
            "input",
            {
              className: GameServerPanel_default.input,
              value: version,
              onChange: (e) => setVersion(e.target.value),
              placeholder: "Minecraft \u7248\u672C\uFF08\u5982 1.21.4\uFF09",
              required: true
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
            "input",
            {
              className: GameServerPanel_default.input,
              type: "number",
              value: port,
              onChange: (e) => setPort(Number(e.target.value) || 25565),
              placeholder: "\u7AEF\u53E3"
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
            "input",
            {
              className: GameServerPanel_default.input,
              type: "number",
              value: maxRamMb,
              onChange: (e) => setMaxRamMb(Number(e.target.value) || 4096),
              placeholder: "\u6700\u5927\u5185\u5B58 (MB)"
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("label", { className: GameServerPanel_default.eulaLabel, children: [
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
            "input",
            {
              type: "checkbox",
              checked: eulaAccepted,
              onChange: (e) => setEulaAccepted(e.target.checked)
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("span", { children: [
            "\u6211\u5DF2\u9605\u8BFB\u5E76\u540C\u610F",
            " ",
            /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("a", { href: "https://aka.ms/MinecraftEULA", target: "_blank", rel: "noreferrer", children: "Mojang EULA" })
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("button", { type: "submit", className: `${GameServerPanel_default.btn} ${GameServerPanel_default.btnPrimary}`, disabled: busy, children: busy ? "\u6267\u884C\u4E2D..." : "\u521B\u5EFA\u5E76\u6821\u9A8C SHA-256" })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: GameServerPanel_default.card, children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: GameServerPanel_default.head, children: /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("h3", { className: GameServerPanel_default.title, children: [
        "\u5DF2\u6258\u7BA1\u5B9E\u4F8B (",
        state?.instances.length ?? 0,
        ")"
      ] }) }),
      (state?.instances.length ?? 0) === 0 ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: GameServerPanel_default.muted, children: "\u6682\u65E0\u5B9E\u4F8B\uFF0C\u53EF\u5728\u4E0A\u65B9\u521B\u5EFA\u6216\u76F4\u63A5\u8BA9\u5927\u80A5\u9C7C\u534F\u52A9\u5F00\u670D\u3002" }) : /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: GameServerPanel_default.instanceList, children: state.instances.map((inst) => /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: GameServerPanel_default.instanceCard, children: [
        /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: GameServerPanel_default.head, children: [
          /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("strong", { children: inst.instanceId }),
            " ",
            /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("span", { className: GameServerPanel_default.muted, children: [
              inst.core,
              " ",
              inst.minecraftVersion,
              " \xB7 :",
              inst.port,
              " \xB7 Java ",
              inst.minimumJava,
              "+"
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: `${GameServerPanel_default.chip} ${inst.state === "running" ? GameServerPanel_default.chipReady : ""}`, children: inst.state })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: GameServerPanel_default.row, children: [
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
            "button",
            {
              type: "button",
              className: GameServerPanel_default.btn,
              disabled: busy,
              onClick: () => void handleInstanceAction(inst.instanceId, "start"),
              children: "\u542F\u52A8"
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
            "button",
            {
              type: "button",
              className: GameServerPanel_default.btn,
              disabled: busy,
              onClick: () => void handleInstanceAction(inst.instanceId, "stop"),
              children: "\u4F18\u96C5\u505C\u6B62"
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
            "button",
            {
              type: "button",
              className: GameServerPanel_default.btn,
              disabled: busy,
              onClick: () => void handleInstanceAction(inst.instanceId, "health"),
              children: "\u5065\u5EB7\u68C0\u67E5"
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
            "button",
            {
              type: "button",
              className: GameServerPanel_default.btn,
              disabled: busy,
              onClick: () => void handleInstanceAction(inst.instanceId, "logs"),
              children: "\u67E5\u770B\u65E5\u5FD7"
            }
          )
        ] })
      ] }, inst.instanceId)) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: GameServerPanel_default.card, children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: GameServerPanel_default.head, children: /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("h3", { className: GameServerPanel_default.title, children: "\u6700\u8FD1\u65E5\u5FD7" }) }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("pre", { className: GameServerPanel_default.log, children: selectedLogs.length > 0 ? selectedLogs.join("\n") : (state?.logs ?? []).length > 0 ? state.logs.map((l) => `[${l.at.slice(11, 19)}] [${l.instanceId}] ${l.line}`).join("\n") : "\u6682\u65E0\u65E5\u5FD7\u8F93\u51FA\u3002" })
    ] })
  ] });
}

// packages/ai/dsh-adapter/src/client/workbench/GameServerWorkbench.module.css
if (typeof document !== "undefined" && !document.querySelector('style[data-plugin-css="dsh-ai-game-server/packages/ai/dsh-adapter/src/client/workbench/GameServerWorkbench.module.css"]')) {
  const style = document.createElement("style");
  style.dataset.plugin = "dsh-ai-game-server";
  style.dataset.pluginCss = "dsh-ai-game-server/packages/ai/dsh-adapter/src/client/workbench/GameServerWorkbench.module.css";
  style.textContent = ".dgs-GameServerWorkbench-workbench-ad826b {\n  max-width: 1120px;\n  margin: 0 auto;\n  padding: 24px 28px 36px;\n  height: 100%;\n  overflow-y: auto;\n  box-sizing: border-box;\n  color: var(--dsw-alias-label-primary, #e6edf5);\n  font-size: 13px;\n}\n\n.dgs-GameServerWorkbench-header-ad826b {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  margin-bottom: 16px;\n}\n\n.dgs-GameServerWorkbench-title-ad826b {\n  font-weight: 600;\n  font-size: 18px;\n  margin: 0;\n}\n\n.dgs-GameServerWorkbench-subtitle-ad826b {\n  color: var(--dsw-alias-label-secondary, #8fa0b5);\n  font-size: 12px;\n}\n";
  document.head.appendChild(style);
}
var GameServerWorkbench_default = { "workbench": "dgs-GameServerWorkbench-workbench-ad826b", "header": "dgs-GameServerWorkbench-header-ad826b", "title": "dgs-GameServerWorkbench-title-ad826b", "subtitle": "dgs-GameServerWorkbench-subtitle-ad826b" };

// packages/ai/dsh-adapter/src/client/workbench/GameServerWorkbench.tsx
var import_jsx_runtime8 = require("react/jsx-runtime");
function GameServerWorkbench() {
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: GameServerWorkbench_default.workbench, children: [
    /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: GameServerWorkbench_default.header, children: [
      /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(ServerGlyph, { size: 22 }),
      /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("h2", { className: GameServerWorkbench_default.title, children: "\u6E38\u620F\u670D\u52A1\u5668\u5DE5\u4F5C\u53F0" }),
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("div", { className: GameServerWorkbench_default.subtitle, children: "Minecraft \u4E94\u5927\u7C7B\u591A\u6838\u5FC3\u7BA1\u7406 \xB7 \u73AF\u5883\u68C0\u6D4B \xB7 \u539F\u751F\u5BA1\u6279\u4E0E\u5B9E\u65F6\u65E5\u5FD7" })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(GameServerPanel, {})
  ] });
}

// packages/ai/dsh-adapter/src/client/apply.ts
function apply(ctx) {
  const PLUGIN_ID = "dsh-ai-game-server";
  if (ctx.inject) {
    ctx.inject(["layout"], (scopedCtx) => {
      if (typeof scopedCtx.layout?.selectPanel === "function") {
        setLayoutSelectPanel((id) => scopedCtx.layout?.selectPanel?.(id));
        scopedCtx.effect(() => () => {
          setLayoutSelectPanel(void 0);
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
        WorkspaceSecondaryMenu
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
        GameServerWorkbench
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
        GameServerSettings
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

// packages/ai/dsh-adapter/src/client/index.ts
var name = "dsh-ai-game-server-client";
var inject = ["sidebarRightTabs", "slots"];
var index_default = { name, inject, apply };

    return module.exports;
  }
});
