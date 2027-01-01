import { afterEach, expect, it, vi } from "vitest";
import { useDisclosure } from "./disclosure";

let cleanup: () => void;
vi.mock("react", () => ({
  useEffectEvent: (callback: () => void) => callback,
  useLayoutEffect: (setup: () => () => void) => { cleanup = setup(); },
}));
vi.mock("./track-back", () => ({ useOverlayBack: vi.fn() }));

afterEach(() => vi.unstubAllGlobals());

it.each([
  ["confirmation", undefined, "click"],
  ["comments and names", false, null],
  ["floating menu", "pointerdown", "pointerdown"],
] as const)("delivers the outside press and dismisses %s at the right time", async (_, outside, expected) => {
  const page = new EventTarget();
  vi.stubGlobal("document", page);
  const close = vi.fn();
  const activate = vi.fn();
  useDisclosure(true, { current: {} as HTMLElement }, undefined, close, outside);
  page.addEventListener("click", activate);
  try {
    for (const event of ["pointerdown", "pointerup", "click"]) {
      page.dispatchEvent(new Event(event));
      expect(close).toHaveBeenCalledTimes(event === expected ? 1 : 0);
      close.mockClear();
    }
    expect(activate).toHaveBeenCalledOnce();
  } finally {
    cleanup();
    await Promise.resolve();
  }
  page.dispatchEvent(new Event("pointerdown"));
  page.dispatchEvent(new Event("click"));
  expect(close).not.toHaveBeenCalled();
});
