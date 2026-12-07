export type WorkbenchSection = "instances" | "create" | "env-check" | "logs";

export interface WorkbenchNavigationRequest {
  section: WorkbenchSection;
  requestId: number;
}

type NavigationListener = (request: WorkbenchNavigationRequest) => void;

const listeners = new Set<NavigationListener>();
let pendingRequest: WorkbenchNavigationRequest | undefined;
let nextRequestId = 0;

export function requestWorkbenchNavigation(section: WorkbenchSection): void {
  const request = { section, requestId: ++nextRequestId };
  if (listeners.size === 0) {
    pendingRequest = request;
    return;
  }

  for (const listener of listeners) listener(request);
}

export function subscribeWorkbenchNavigation(listener: NavigationListener): () => void {
  listeners.add(listener);
  if (pendingRequest) {
    const request = pendingRequest;
    pendingRequest = undefined;
    listener(request);
  }
  return () => listeners.delete(listener);
}
