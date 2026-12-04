export interface CoreInfo {
  id: string;
  name: string;
  category: string;
  description: string;
  implemented: boolean;
}

export interface InstanceInfo {
  instanceId: string;
  core: string;
  category: string;
  minecraftVersion: string;
  port: number;
  state: string;
  minimumJava: number;
}

export interface LogRow {
  at: string;
  instanceId: string;
  level: string;
  line: string;
}

export interface UpdateStatus {
  currentVersion: string;
  latestVersion: string | null;
  latestCommit?: string;
  latestCommitMessage?: string;
  canSelfUpdate?: boolean;
  updateAvailable: boolean;
  checkedAt: string;
  source: "github-release" | "github-main" | "error";
  repoUrl: string;
  releaseUrl: string;
  installSpec: string;
  releaseNotes?: string;
  error?: string;
}

export interface PluginSettings {
  instancesDir: string;
  defaultCore: string;
  defaultMinecraftVersion: string;
  defaultPort: number;
  defaultMinRamMb: number;
  defaultMaxRamMb: number;
  requireApproval: boolean;
  autoCheckUpdate: boolean;
}

export interface StateReply {
  pluginVersion?: string;
  instancesDir: string;
  settings?: PluginSettings;
  cores: CoreInfo[];
  instances: InstanceInfo[];
  logs: LogRow[];
}

export interface ClientContext {
  sidebarRight?: {
    openTab?: (kind: string, options?: Record<string, unknown>) => void;
    commandTarget?: (el: unknown) => unknown;
    openTabFromTarget?: (kind: string, target: unknown) => void;
  };
  sidebarRightTabs: {
    register: (def: {
      id: string;
      kind: string;
      priority?: "extension" | "builtin" | "fallback";
      title: (address?: string) => string;
      guide?: Array<{
        id: string;
        order: number;
        title: () => string;
        description?: () => string;
        icon?: (props: { size?: number }) => any;
      }>;
    }) => () => void;
  };
  slots: {
    inject: (name: string, factory: () => () => void) => () => void;
    register: (
      meta: {
        name: string;
        key?: string;
        id?: string;
        order?: number;
        label?: string | (() => string);
        icon?: (props: { size?: number }) => any;
      },
      component: (...args: any[]) => any,
    ) => () => void;
  };
  layout?: {
    selectPanel?: (id: string) => void;
  };
  inject?: (deps: string[], callback: (scopedCtx: ClientContext) => void) => void;
  effect: (cb: () => void | (() => void), label?: string) => void;
}
