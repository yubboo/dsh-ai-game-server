import { Context } from "cordis";
import { parseToolInput, type ToolName } from "@ai-game-server/contracts-core";
import { PaperAdapter } from "@ai-game-server/minecraft-paper";
import { ControlConnection } from "./connection.js";

export interface DaemonOptions {
  dataDir: string;
  instancesDir: string;
  controlUrl: string;
  token?: string;
}

export async function startDaemon(options: DaemonOptions) {
  let connection: ControlConnection;
  const paper = new PaperAdapter(options.instancesDir, {
    onLog: (instanceId, line) => connection.emitEvent("paper.log", instanceId + ": " + line),
  });

  const execute = async (toolName: ToolName, input: unknown): Promise<unknown> => {
    switch (toolName) {
      case "paper.versions.list":
        parseToolInput(toolName, input);
        return paper.listVersions();
      case "paper.instances.list":
        parseToolInput(toolName, input);
        return paper.listInstances();
      case "paper.environment.check":
        return paper.checkEnvironment(parseToolInput(toolName, input).minecraftVersion);
      case "paper.instance.create":
        return paper.createInstance(parseToolInput(toolName, input));
      case "paper.instance.start":
        return paper.startInstance(parseToolInput(toolName, input).instanceId);
      case "paper.instance.health":
        return paper.checkHealth(parseToolInput(toolName, input).instanceId);
      case "paper.instance.stop":
        return paper.stopInstance(parseToolInput(toolName, input).instanceId);
    }
  };

  connection = new ControlConnection({
    controlUrl: options.controlUrl,
    dataDir: options.dataDir,
    ...(options.token ? { token: options.token } : {}),
    onExecute: execute,
  });

  const root = new Context();
  const runtime = await root.plugin(() => {
    connection.start();
    return () => connection.close();
  });

  return {
    close: async () => { await runtime.dispose(); },
  };
}

export { ControlConnection } from "./connection.js";
