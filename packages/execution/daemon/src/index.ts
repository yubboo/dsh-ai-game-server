import { Context } from "cordis";
import { ControlLinkService, type ControlLinkConfig } from "./connection.js";
import { ToolRegistryService } from "./tool-registry.js";

export interface DaemonRuntimeOptions extends ControlLinkConfig {
  plugins?: Array<(ctx: Context) => void>;
}

export async function startDaemon(options: DaemonRuntimeOptions) {
  const root = new Context();
  root.plugin(ToolRegistryService);
  for (const mount of options.plugins ?? []) {
    mount(root);
  }
  root.plugin(ControlLinkService, {
    controlUrl: options.controlUrl,
    dataDir: options.dataDir,
    ...(options.token ? { token: options.token } : {}),
    ...(options.nodeName ? { nodeName: options.nodeName } : {}),
    ...(options.version ? { version: options.version } : {}),
  });

  await root.start();

  return {
    ctx: root,
    close: async () => {
      await root.stop();
    },
  };
}

export { ToolRegistryService, type ExecutionSink } from "./tool-registry.js";
export { ControlLinkService, type ControlLinkConfig } from "./connection.js";
export type { RegisteredTool, ToolExecutionContext, ToolLogInput } from "./types.js";
