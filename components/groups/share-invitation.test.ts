import { expect, it, vi } from "vitest";
import { autoOpen } from "./share-invitation";

it("only consumes a new request once, even when Activity restarts the effect", () => {
  const shown = { current: false };
  const open = vi.fn();
  vi.stubGlobal("requestAnimationFrame", (run: () => void) => run());
  try {
    autoOpen(true, shown, open);
    autoOpen(true, shown, open);
    expect(open).toHaveBeenCalledOnce();
    autoOpen(false, shown, open);
    autoOpen(true, shown, open);
    expect(open).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllGlobals();
  }
});
