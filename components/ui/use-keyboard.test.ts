import { expect, test, vi } from "vitest";
import { useKeyboard, visibleArea } from "./use-keyboard";

vi.mock("react", () => ({ useLayoutEffect: (effect: () => void) => effect() }));

test("a panel gets the part of the page that the keyboard leaves free", () => {
  expect(visibleArea({ height: 430, offsetTop: 0, scale: 1 }, 844)).toEqual({ top: 0, height: 430, bottom: 414 });
  expect(visibleArea({ height: 430, offsetTop: 300, scale: 1 }, 844)).toEqual({ top: 300, height: 430, bottom: 114 });
  expect(visibleArea({ height: 430, offsetTop: 420, scale: 1 }, 844)?.bottom).toBe(0);
});

test("without a keyboard, or zoomed in, panels keep their own place", () => {
  expect(visibleArea({ height: 844, offsetTop: 0, scale: 1 }, 844)).toBeNull();
  expect(visibleArea({ height: 780, offsetTop: 0, scale: 1 }, 844)).toBeNull();
  expect(visibleArea({ height: 430, offsetTop: 100, scale: 2 }, 844)).toBeNull();
});

test("a still-focused composer measures before each keyboard opening, never on a suggestion resize", () => {
  const viewport = Object.assign(new EventTarget(), { height: 844, offsetTop: 0, scale: 1 });
  const field = Object.assign(new EventTarget(), { matches: () => true, hasAttribute: () => true });
  const node = {
    dataset: {} as DOMStringMap, contains: (target: unknown) => target === field,
    style: { setProperty: vi.fn(), removeProperty: vi.fn() },
  };
  const captures: (string | undefined)[] = [];
  field.addEventListener("keyboardopen", () => captures.push(node.dataset.keyboard));
  vi.stubGlobal("window", { visualViewport: viewport });
  vi.stubGlobal("document", { activeElement: field, documentElement: { clientHeight: 844 } });
  try {
    useKeyboard({ current: node as unknown as HTMLElement });
    for (const height of [430, 400, 430, 844, 430, 420]) {
      viewport.height = height;
      viewport.dispatchEvent(new Event("resize"));
      viewport.dispatchEvent(new Event("scroll"));
    }
    expect(captures).toEqual([undefined, undefined]);
  } finally {
    vi.unstubAllGlobals();
  }
});
