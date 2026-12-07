import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const hostEntry = resolve(rootDir, "packages/ai/dsh-adapter/src/host.ts");
const clientEntry = resolve(rootDir, "packages/ai/dsh-adapter/src/client/index.ts");
const rootPkg = JSON.parse(await readFile(resolve(rootDir, "package.json"), "utf8")) as { version?: string };
const pluginVersion = rootPkg.version?.trim() || "0.1.0";

function createCssModulesPlugin(): esbuild.Plugin {
  return {
    name: "dsh-css-modules",
    setup(build) {
      build.onLoad({ filter: /\.module\.css$/ }, async (args) => {
        const rawCss = await readFile(args.path, "utf8");
        const relPath = relative(rootDir, args.path).replace(/\\/g, "/");
        const hash = createHash("sha1").update(relPath).digest("hex").slice(0, 6);
        const base = basename(args.path, ".module.css").replace(/[^a-zA-Z0-9_-]/g, "");
        const classMap: Record<string, string> = {};

        // Replace class selectors (outside property values) with scoped class names
        const scopedCss = rawCss.replace(
          /(^|[\s,>+~(])\.([a-zA-Z_][a-zA-Z0-9_-]*)(?=[\s.,:>+~[\]{)]|$)/gm,
          (_match, prefix: string, cls: string) => {
            if (!classMap[cls]) {
              classMap[cls] = `dgs-${base}-${cls}-${hash}`;
            }
            return `${prefix}.${classMap[cls]}`;
          },
        );

        const styleId = `dsh-ai-game-server/${relPath}`;
        const js = [
          `if (typeof document !== "undefined" && !document.querySelector('style[data-plugin-css=${JSON.stringify(styleId)}]')) {`,
          `  const style = document.createElement("style");`,
          `  style.dataset.plugin = "dsh-ai-game-server";`,
          `  style.dataset.pluginCss = ${JSON.stringify(styleId)};`,
          `  style.textContent = ${JSON.stringify(scopedCss)};`,
          `  document.head.appendChild(style);`,
          `}`,
          `export default ${JSON.stringify(classMap)};`,
        ].join("\n");

        return { contents: js, loader: "js" };
      });
    },
  };
}

async function buildHost(outFile: string): Promise<void> {
  await mkdir(dirname(outFile), { recursive: true });
  await esbuild.build({
    entryPoints: [hostEntry],
    outfile: outFile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node24",
    external: ["node:*"],
    define: {
      __DSH_PLUGIN_VERSION__: JSON.stringify(pluginVersion),
    },
    banner: {
      js: 'import { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);',
    },
    sourcemap: false,
    minify: false,
  });
}

async function buildClient(outFile: string, packageId: string): Promise<void> {
  await mkdir(dirname(outFile), { recursive: true });
  const result = await esbuild.build({
    entryPoints: [clientEntry],
    bundle: true,
    write: false,
    platform: "browser",
    format: "cjs",
    jsx: "automatic",
    target: "es2022",
    external: ["react", "react/jsx-runtime", "react-dom", "react-dom/client"],
    plugins: [createCssModulesPlugin()],
    sourcemap: false,
    minify: false,
  });

  const cjsCode = result.outputFiles[0]?.text ?? "";
  const wrapped = [
    "window.__ModuleLoader__.load({",
    `  id: ${JSON.stringify(packageId)},`,
    "  factory: (require) => {",
    "    var module = { exports: {} };",
    "    var exports = module.exports;",
    cjsCode,
    "    return module.exports;",
    "  }",
    "});",
    "",
  ].join("\n");

  await writeFile(outFile, wrapped, "utf8");
}

await Promise.all([
  buildHost(resolve(rootDir, "lib/index.js")),
  buildClient(resolve(rootDir, "lib/client.js"), "dsh-ai-game-server"),
  buildHost(resolve(rootDir, "packages/ai/dsh-adapter/lib/index.js")),
  buildClient(resolve(rootDir, "packages/ai/dsh-adapter/lib/client.js"), "@dsh-ai-game-server/dsh-adapter"),
]);

console.log("DSH 原生插件构建完成（TS -> lib/index.js + lib/client.js）");
