import { act, Activity } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { ReturnLink } from "./return-link";

afterEach(() => vi.unstubAllGlobals());

it.each(["/g/a/agregar", "/?manage=a&add=1", "/g/a/nuevo", "/g/a/ajustes", "/g/a/personas/me"])("returns focus without scrolling twice from %s", href => {
  const doc = new EventTarget();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", { document: doc, HTMLIFrameElement: class {} });
  const original = { __NA: true, overlay: 3 };
  vi.stubGlobal("history", { state: original, replaceState(state: unknown) { Object.assign(history, { state }); } });
  vi.stubGlobal("requestAnimationFrame", (run: () => void) => run());
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  const host = Object.assign(new EventTarget(), { nodeType: 1, tagName: "DIV", ownerDocument: doc });
  const root = createRoot(host as unknown as HTMLElement);
  const focus = vi.fn();
  let navigate!: () => void;
  const sidebar = href.endsWith("ajustes") || href.endsWith("/me");
  function Visit({ active }: { active: boolean }) {
    const link = ReturnLink({ href, focusKey: sidebar ? "sidebar:" + href : href, "aria-current": active ? "page" : undefined });
    link.props.ref.current = { isConnected: true, focus };
    navigate = link.props.onNavigate;
    return null;
  }
  const visit = (visible: boolean) => act(() => {
    root.render(<Activity mode={sidebar || visible ? "visible" : "hidden"}><Visit active={sidebar && !visible} /></Activity>);
  });
  try {
    visit(true);
    expect(focus).not.toHaveBeenCalled();
    for (const count of [1, 2]) {
      navigate();
      const previous = history.state;
      Object.assign(history, { state: original });
      visit(false);
      Object.assign(history, { state: previous });
      visit(true);
      expect(focus).toHaveBeenCalledTimes(count);
      expect(focus).toHaveBeenCalledWith({ preventScroll: true });
      expect(history.state).toEqual(original);
    }
  } finally {
    act(() => root.unmount());
  }
});
