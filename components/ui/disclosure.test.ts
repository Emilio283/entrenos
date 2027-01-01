import { afterEach, expect, it, vi } from "vitest";
import { useDisclosure } from "./disclosure";

let cleanup: () => void;
vi.mock("react", () => ({
  useEffectEvent: (callback: () => void) => callback,
  useLayoutEffect: (setup: () => () => void) => { cleanup = setup(); },
}));
vi.mock("./track-back", () => ({ useOverlayBack: vi.fn() }));

afterEach(() => vi.unstubAllGlobals());

it("keeps the next button in place until its click has a target", async () => {
  const page = new EventTarget();
  vi.stubGlobal("document", page);
  const close = vi.fn();
  const panel = {} as HTMLElement;
  useDisclosure(true, { current: panel }, undefined, close);
  try {
    page.dispatchEvent(new Event("pointerdown"));
    page.dispatchEvent(new Event("pointerup"));
    expect(close).not.toHaveBeenCalled();
    page.dispatchEvent(new Event("click"));
    expect(close).toHaveBeenCalledOnce();
  } finally {
    cleanup();
    await Promise.resolve();
  }
  page.dispatchEvent(new Event("click"));
  expect(close).toHaveBeenCalledOnce();
});
