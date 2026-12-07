import { describe, expect, it, vi } from "vitest";
import { requestWorkbenchNavigation, subscribeWorkbenchNavigation } from "../src/client/workbench/workbench-navigation.js";

describe("workbench navigation", () => {
  it("delivers a menu request after the workbench mounts", () => {
    requestWorkbenchNavigation("logs");
    const listener = vi.fn();
    const unsubscribe = subscribeWorkbenchNavigation(listener);

    expect(listener).toHaveBeenCalledOnce();
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ section: "logs" }));

    unsubscribe();
    const nextListener = vi.fn();
    const unsubscribeNext = subscribeWorkbenchNavigation(nextListener);
    expect(nextListener).not.toHaveBeenCalled();
    unsubscribeNext();
  });

  it("sends later requests to the mounted workbench with distinct request ids", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeWorkbenchNavigation(listener);

    requestWorkbenchNavigation("create");
    requestWorkbenchNavigation("env-check");

    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener.mock.calls[0]?.[0].section).toBe("create");
    expect(listener.mock.calls[1]?.[0].section).toBe("env-check");
    expect(listener.mock.calls[0]?.[0].requestId).not.toBe(listener.mock.calls[1]?.[0].requestId);
    unsubscribe();
  });
});
