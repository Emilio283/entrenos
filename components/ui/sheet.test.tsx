import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Sheet } from "./sheet";
import { finishExit } from "./overlay";

let last: unknown;
vi.mock("react", async original => ({
  ...await original<typeof import("react")>(),
  useCallback: (fn: unknown) => fn,
  useState: (initial: unknown) => {
    if (last === undefined) last = initial;
    return [last, (value: unknown) => { last = value; }];
  },
}));

beforeEach(() => {
  last = undefined;
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("document", { documentElement: {} });
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "240ms" }));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function sheet(title = "") {
  const props = { open: !!title, title, kind: "bottom" as const, onClose: vi.fn(), children: title && "Private " + title };
  const previous = last;
  const element = Sheet(props);
  return previous === last ? element : Sheet(props);
}

function closing() {
  sheet("Receipt");
  const element = sheet()!;
  const transition = Promise.withResolvers<void>();
  const node = { getAnimations: () => [{ transitionProperty: "transform", finished: transition.promise }] };
  const cancel = finishExit(node as unknown as HTMLDialogElement, element.props.onExited);
  return { cancel, finish: transition.resolve, element };
}

it("keeps the inert header and receipt only until the exit finishes", async () => {
  const { element, finish } = closing();
  const html = renderToStaticMarkup(element);
  expect(html).toContain("inert");
  expect(html).toContain('aria-label="Receipt"');
  expect(html).toContain("</button>");
  expect(html).toContain("Private Receipt");
  finish();
  await Promise.resolve();
  expect(sheet()).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
});

it("removes private content by the deadline even when the transition never resolves", () => {
  closing();
  vi.advanceTimersByTime(239);
  expect(sheet()).not.toBeNull();
  vi.advanceTimersByTime(1);
  expect(sheet()).toBeNull();
});

it("clears the receipt synchronously with reduced motion", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  closing();
  expect(sheet()).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
});

it("reopens immediately and ignores the previous animation and timeout", async () => {
  const { cancel, finish } = closing();
  cancel?.();
  const html = renderToStaticMarkup(sheet("Edit"));
  expect(html).toContain("Private Edit");
  expect(html).not.toContain("Receipt");
  finish();
  await vi.advanceTimersByTimeAsync(240);
  expect(sheet()?.props.title).toBe("Edit");
});
