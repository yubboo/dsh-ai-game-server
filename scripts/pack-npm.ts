import { execFileSync } from "node:child_process";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const distDir = resolve(rootDir, "dist");
const stageDir = resolve(distDir, "npm-package");

interface RootPackageJson {
  version: string;
  description?: string;
  repository?: unknown;
  engines?: Record<string, string>;
  dsh?: unknown;
}

const rootPkg = JSON.parse(await readFile(resolve(rootDir, "package.json"), "utf8")) as RootPackageJson;
const versionArgIndex = process.argv.indexOf("--version");
const targetVersion =
  versionArgIndex >= 0 && process.argv[versionArgIndex + 1]
    ? process.argv[versionArgIndex + 1]!.trim()
    : rootPkg.version;

if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(targetVersion)) {
  throw new Error(`版本号格式无效：${targetVersion}`);
}

// 1. 先重新编译最新 DSH 原生插件产物（lib/index.js + lib/client.js）
console.log("1/3 构建最新 DSH 原生插件产物...");
execFileSync("pnpm", ["build:plugin"], {
  cwd: rootDir,
  stdio: "inherit",
  shell: process.platform === "win32",
});

// 2. 组装干净的独立 npm 包目录（无 workspace:* 依赖、非 private）
console.log("2/3 生成独立 npm 包目录 dist/npm-package ...");
await rm(stageDir, { recursive: true, force: true });
await mkdir(resolve(stageDir, "lib"), { recursive: true });

const publishPkg = {
  name: "dsh-ai-game-server",
  version: targetVersion,
  description:
    rootPkg.description ??
    "DSH（大肥鱼）原生游戏服务器自动化运维插件（Minecraft 五大类多核心 + 原生审批 + 右侧边栏控制面板）",
  license: "MIT",
  type: "module",
  main: "./lib/index.js",
  exports: {
    ".": "./lib/index.js",
    "./client": "./lib/client.js",
    "./package.json": "./package.json",
  },
  keywords: ["dsh", "dsh-plugin", "deepseek-harness", "minecraft", "game-server"],
  repository: rootPkg.repository ?? {
    type: "git",
    url: "https://github.com/yubboo/dsh-ai-game-server.git",
  },
  engines: rootPkg.engines ?? {
    node: ">=24.9.0",
    dsh: ">=0.2.0-rc.0",
  },
  dsh: rootPkg.dsh ?? {
    bundle: { patch: "./cordis.patch.yml" },
    client: {
      platform: "web",
      inject: ["@deepseek-ai/dsh-client-ui-sidebar-right"],
    },
  },
  files: ["lib/index.js", "lib/client.js", "cordis.patch.yml", "README.md"],
};

await writeFile(resolve(stageDir, "package.json"), JSON.stringify(publishPkg, null, 2) + "\n", "utf8");
await cp(resolve(rootDir, "lib/index.js"), resolve(stageDir, "lib/index.js"));
await cp(resolve(rootDir, "lib/client.js"), resolve(stageDir, "lib/client.js"));
await cp(resolve(rootDir, "cordis.patch.yml"), resolve(stageDir, "cordis.patch.yml"));
await cp(resolve(rootDir, "README.md"), resolve(stageDir, "README.md"));

// 3. 调用 npm pack 生成 .tgz 安装包
console.log("3/3 打包 dsh-ai-game-server .tgz 安装包...");
execFileSync(
  "npm",
  ["pack", "--pack-destination", distDir],
  {
    cwd: stageDir,
    stdio: "inherit",
    shell: process.platform === "win32",
  },
);

const tgzPath = resolve(distDir, `dsh-ai-game-server-${targetVersion}.tgz`);
console.log("");
console.log(`✔ npm 包创建完成！`);
console.log(`  包名与版本 : dsh-ai-game-server@${targetVersion}`);
console.log(`  离线安装包 : ${tgzPath}`);
console.log(`  发布目录   : ${stageDir}`);
console.log(`  后续发布到 npm（需要时运行）: cd "${stageDir}" && npm publish --access public`);
