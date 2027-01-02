import { act, Activity, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { NewGroup } from "./editor";
import { useLeaveGuard } from "../ui/leave";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("@/app/g/[group]/admin/actions", () => ({}));

afterEach(() => vi.unstubAllGlobals());

it("guards a fresh group form again after discard, creation and a cached return", async () => {
  const doc = new EventTarget();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", { document: doc, HTMLIFrameElement: class {} });
  vi.stubGlobal("HTMLInputElement", class {});
  vi.stubGlobal("HTMLTextAreaElement", class {});
  const host = Object.assign(new EventTarget(), { nodeType: 1, tagName: "DIV", ownerDocument: doc });
  const root = createRoot(host as unknown as HTMLElement);
  const form = { current: {
    querySelector: (key: string) => key === "[data-leave]" ? { dataset: { leave: "Club" } } : null,
    querySelectorAll: () => [],
  } as unknown as HTMLElement };
  let page: ReturnType<typeof NewGroup>;
  let guard: ReturnType<typeof useLeaveGuard>;
  function Visit() {
    const view = NewGroup({ home: "/g/a", names: [] });
    const current = useLeaveGuard(form);
    useLayoutEffect(() => { page = view; guard = current; });
    return null;
  }
  const visit = (visible: boolean) => act(() => {
    root.render(<Activity mode={visible ? "visible" : "hidden"}><Visit /></Activity>);
  });
  try {
    visit(true);
    for (const path of ["/g/a", "/g/b/admin", "/g/a"]) {
      const editor = page!.props.children;
      expect(guard!.prompt).toBeUndefined();
      act(() => guard.leave(editor.props.close));
      expect(guard!.prompt).toBeDefined();
      if (path === "/g/a") act(() => guard.prompt!.props.discard());
      else {
        act(() => guard.stay());
        act(() => editor.props.standalone(path));
      }
      expect(page!).toBeNull();
      await vi.waitFor(() => expect(replace).toHaveBeenLastCalledWith(path));
      visit(false);
      visit(true);
      expect(page!).not.toBeNull();
    }
    act(() => guard.leave(vi.fn()));
    visit(false);
    visit(true);
    expect(guard!.prompt).toBeUndefined();
  } finally {
    act(() => root.unmount());
  }
});
