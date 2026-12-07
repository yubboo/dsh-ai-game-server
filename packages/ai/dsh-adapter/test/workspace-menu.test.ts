import { afterEach, describe, expect, it, vi } from "vitest";

const reactRootMock = vi.hoisted(() => {
  const root = { render: vi.fn(), unmount: vi.fn() };
  return { root, createRoot: vi.fn(() => root) };
});

vi.mock("react-dom/client", () => ({ createRoot: reactRootMock.createRoot }));
vi.mock("react-dom", () => ({ createPortal: (children: unknown) => children }));

import { mountWorkspaceHeaderMenu } from "../src/client/sidebar/mount-workspace-menu.js";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("workspace secondary menu mount", () => {
  it("adds a separate toolbar control and an in-place directory mount, leaving search untouched", () => {
    const container = {
      className: "",
      dataset: {} as Record<string, string>,
      isConnected: false,
      parentElement: null as unknown,
      remove: vi.fn(() => {
        container.isConnected = false;
        container.parentElement = null;
      }),
    };
    const portalTarget = {
      className: "",
      dataset: {} as Record<string, string>,
      isConnected: false,
      parentElement: null as unknown,
      remove: vi.fn(() => {
        portalTarget.isConnected = false;
        portalTarget.parentElement = null;
      }),
    };
    const headerActions = {};
    const searchSlot = { parentElement: null as unknown, nextElementSibling: headerActions };
    const searchRoot = { parentElement: searchSlot };
    const searchInput = { parentElement: searchRoot, value: "keep this query" };
    const header = {
      isConnected: true,
      insertBefore: vi.fn((node: typeof container, _before: unknown) => {
        node.isConnected = true;
        node.parentElement = header;
        return node;
      }),
      querySelector: vi.fn(() => searchInput),
    };
    searchSlot.parentElement = header;
    const listArea = {
      isConnected: true,
      append: vi.fn((node: typeof portalTarget) => {
        node.isConnected = true;
        node.parentElement = listArea;
      }),
      removeAttribute: vi.fn(),
    };
    const documentMock = {
      documentElement: {},
      querySelector: vi.fn((selector: string) => (
        selector === "[data-sidebar-workspace-header]" ? header : listArea
      )),
      createElement: vi.fn((tag: string) => tag === "div" && documentMock.createElement.mock.calls.length === 1
        ? container
        : portalTarget),
    };
    let observer: { observe: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> } | undefined;
    class TestMutationObserver {
      observe = vi.fn();
      disconnect = vi.fn();

      constructor(_callback: MutationCallback) {
        observer = this;
      }
    }

    vi.stubGlobal("document", documentMock as unknown as Document);
    vi.stubGlobal("MutationObserver", TestMutationObserver);

    const dispose = mountWorkspaceHeaderMenu();

    expect(documentMock.querySelector).toHaveBeenCalledWith("[data-sidebar-workspace-header]");
    expect(documentMock.querySelector).toHaveBeenCalledWith("[data-sidebar-list-area]");
    expect(header.insertBefore).toHaveBeenCalledWith(container, headerActions);
    expect(container.dataset.dgsWorkspaceMenu).toBe("true");
    expect(listArea.append).toHaveBeenCalledWith(portalTarget);
    expect(portalTarget.dataset.dgsDirectoryMount).toBe("true");
    expect(searchInput.value).toBe("keep this query");
    expect(reactRootMock.createRoot).toHaveBeenCalledWith(container);
    expect(reactRootMock.root.render).toHaveBeenCalledOnce();

    dispose();

    expect(observer?.disconnect).toHaveBeenCalledOnce();
    expect(reactRootMock.root.unmount).toHaveBeenCalledOnce();
    expect(listArea.removeAttribute).toHaveBeenCalledWith("data-dgs-directory-open");
    expect(container.remove).toHaveBeenCalledOnce();
    expect(portalTarget.remove).toHaveBeenCalledOnce();
  });
});
