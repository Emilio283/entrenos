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

function useTestMenu() {
  const page = new EventTarget();
  vi.stubGlobal("document", page);
  const close = vi.fn();
  const activate = vi.fn();
  const drag = vi.fn();
  const trigger = { focus: vi.fn() } as unknown as HTMLElement;
  useDisclosure(true, { current: {} as HTMLElement }, { current: trigger }, close, "pointerdown");
  page.addEventListener("pointerdown", drag);
  const click = (detail = 1) => {
    const event = Object.assign(new Event("click", { cancelable: true }), { detail });
    page.addEventListener("click", activate);
    const allowed = page.dispatchEvent(event);
    page.removeEventListener("click", activate);
    return allowed;
  };
  return { page, close, activate, drag, trigger, click };
}

it("dismisses the menu before a viewer drag and consumes only that press after cleanup", async () => {
  const { page, close, activate, drag, click } = useTestMenu();
  page.dispatchEvent(new Event("pointerdown"));
  expect(close).toHaveBeenCalledOnce();
  expect(drag).not.toHaveBeenCalled();
  cleanup();
  await Promise.resolve();
  page.dispatchEvent(new Event("pointerup"));
  expect(click()).toBe(false);
  expect(activate).not.toHaveBeenCalled();
  page.dispatchEvent(new Event("pointerdown"));
  expect(click()).toBe(true);
  expect(activate).toHaveBeenCalledOnce();
});

it.each(["pointerup", "pointercancel"])("allows the next activation after a drag ending in %s without a click", async end => {
  const { page, click, activate } = useTestMenu();
  page.dispatchEvent(new Event("pointerdown"));
  cleanup();
  await Promise.resolve();
  page.dispatchEvent(new Event(end));
  expect(click(0)).toBe(true);
  page.dispatchEvent(new Event("pointerdown"));
  expect(click()).toBe(true);
  expect(activate).toHaveBeenCalledTimes(2);
});

it("leaves a second press on the menu trigger to its own toggle", async () => {
  const { page, trigger, close, click } = useTestMenu();
  page.dispatchEvent(Object.assign(new Event("pointerdown"), { composedPath: () => [trigger] }));
  expect(close).not.toHaveBeenCalled();
  expect(click()).toBe(true);
  cleanup();
  await Promise.resolve();
});
