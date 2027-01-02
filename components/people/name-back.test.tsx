import { act, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { useNameSave } from "./name-save";

vi.mock("../ui/use-refresh", () => ({ useRefresh: () => vi.fn() }));

it("holds browser Back on a failed name save, then releases one exit on retry", async () => {
  const doc = new EventTarget();
  const browser = Object.assign(new EventTarget(), { document: doc, HTMLIFrameElement: class {}, scrollTo: vi.fn() });
  const pop = () => {
    Object.assign(history, { state: null });
    browser.dispatchEvent(new Event("popstate"));
  };
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("window", browser);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("requestAnimationFrame", vi.fn());
  vi.stubGlobal("history", {
    state: null, pushState: (state: unknown) => Object.assign(history, { state }), back: vi.fn(pop),
  });
  const host = Object.assign(new EventTarget(), { nodeType: 1, tagName: "DIV", ownerDocument: doc });
  const root = createRoot(host as unknown as HTMLElement);
  const save = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  const leave = vi.fn();
  const field = { value: "Ana", defaultValue: "Alex" } as HTMLInputElement;
  let name!: ReturnType<typeof useNameSave>;
  function Visit() {
    const current = useNameSave(save, leave);
    useLayoutEffect(() => {
      name = current;
      current.input.current = field;
    });
    return null;
  }
  try {
    act(() => root.render(<Visit />));
    act(() => name.edit(true));
    await act(async () => pop());
    expect(save).toHaveBeenCalledOnce();
    expect(leave).not.toHaveBeenCalled();
    expect(field.value).toBe("Ana");
    expect(history.state.overlay).toBeDefined();
    await act(async () => {
      const blur = name.commit();
      pop();
      await blur;
    });
    expect(save).toHaveBeenCalledTimes(2);
    expect(history.back).toHaveBeenCalledOnce();
    expect(leave).toHaveBeenCalledOnce();
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
  }
});
