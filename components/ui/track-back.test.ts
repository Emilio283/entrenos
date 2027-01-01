import { expect, it, vi } from "vitest";
import { trackBack } from "./track-back";

it("closes only the top layer and reuses its entry when a menu opens a sheet", async () => {
  const events = new EventTarget();
  const history = {
    state: null,
    pushState: vi.fn(function (this: History, state) { Object.assign(this, { state }); }),
    back: vi.fn(),
  };
  vi.stubGlobal("history", history);
  vi.stubGlobal("window", events);
  try {
    const outer = vi.fn();
    const inner = vi.fn();
    const closeOuter = trackBack(outer);
    const first = history.state;
    trackBack(vi.fn())();
    const closeInner = trackBack(inner);
    await Promise.resolve();
    expect(history.pushState).toHaveBeenCalledTimes(2);
    expect(history.back).not.toHaveBeenCalled();
    history.state = first;
    events.dispatchEvent(new Event("popstate"));
    expect(inner).toHaveBeenCalledOnce();
    expect(outer).not.toHaveBeenCalled();
    closeInner();
    closeOuter();
    await Promise.resolve();
    expect(history.back).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllGlobals();
  }
});
