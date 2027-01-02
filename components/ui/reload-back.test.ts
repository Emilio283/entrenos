import { afterEach, beforeEach, expect, it, vi } from "vitest";

const url = "https://example.test/historial";
const base = { __NA: true, __PRIVATE_NEXTJS_INTERNALS_TREE: { page: "past" } };
let entries: { url: string; state: typeof history.state }[];
let index: number;
let stop: (() => void) | undefined;

function visit(at: number) {
  index = at;
  window.location.href = entries[index].url;
  window.dispatchEvent(Object.assign(new Event("popstate"), { state: history.state }));
}

function browser() {
  vi.stubGlobal("window", Object.assign(new EventTarget(), {
    location: { href: entries[index].url }, scrollX: 0, scrollY: 711, scrollTo: vi.fn(),
    navigation: {
      get currentEntry() { return { index, key: String(index) }; },
      entries: () => entries,
    },
  }));
  vi.stubGlobal("history", {
    get state() { return entries[index].state; },
    get length() { return entries.length; },
    pushState(state: unknown) { entries.splice(++index, Infinity, { url: window.location.href, state }); },
    replaceState(state: unknown) { entries[index].state = state; },
    go: vi.fn((delta: number) => setTimeout(() => visit(index + delta), 10)),
    back: vi.fn(() => history.go(-1)),
  });
}

async function reload(depth: number) {
  vi.resetModules();
  const old = await import("./track-back");
  for (let i = 0; i < depth; i++) old.trackBack(vi.fn());
  browser();
  vi.resetModules();
  return import("./track-back");
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("requestAnimationFrame", (call: FrameRequestCallback) => setTimeout(call));
  entries = [{ url: "https://example.test/g/a", state: null }, { url, state: base }];
  index = 1;
  browser();
});

afterEach(() => {
  stop?.();
  stop = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each([1, 2])("removes %i abandoned layers on reload without losing scroll or Next state", async depth => {
  const fresh = await reload(depth);
  stop = fresh.watchLayerHistory();
  await vi.runAllTimersAsync();
  expect(history.go).toHaveBeenCalledExactlyOnceWith(-depth);
  expect(window.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 711 }));
  expect(history.state).toEqual(base);
  visit(index - 1);
  expect(index).toBe(0);
});

it("reuses the current entry for a restored form and closes it only on a real Back", async () => {
  const fresh = await reload(1);
  const close = vi.fn(() => release());
  const release = fresh.trackBack(close);
  stop = fresh.watchLayerHistory();
  await vi.runAllTimersAsync();
  expect(index).toBe(2);
  expect(history.go).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
  visit(1);
  await vi.runAllTimersAsync();
  expect(close).toHaveBeenCalledOnce();
  expect(index).toBe(1);
});

it("does not close a form opened during the silent return", async () => {
  const fresh = await reload(2);
  stop = fresh.watchLayerHistory();
  await vi.advanceTimersByTimeAsync(0);
  expect(history.go).toHaveBeenCalledWith(-2);
  const close = vi.fn(() => release());
  const release = fresh.trackBack(close);
  await vi.runAllTimersAsync();
  expect(close).not.toHaveBeenCalled();
  expect(index).toBe(2);
  visit(1);
  expect(close).toHaveBeenCalledOnce();
});

it("cleans an abandoned Forward entry even if Next rewrites its state first", async () => {
  const fresh = await reload(1);
  index = 1;
  window.addEventListener("popstate", () => history.replaceState(base, ""));
  stop = fresh.watchLayerHistory();
  visit(2);
  await vi.runAllTimersAsync();
  expect(index).toBe(1);
  expect(history.go).toHaveBeenCalledOnce();
  visit(2);
  await vi.runAllTimersAsync();
  expect(index).toBe(1);
  expect(history.go).toHaveBeenCalledTimes(2);
});

it.each(["source", "destination", "moved"])("never crosses a page boundary (%s)", async reason => {
  const fresh = await reload(2);
  if (reason === "source") Object.assign(window.location, { href: url + "?different" });
  if (reason === "destination") entries[1].url += "?different";
  stop = fresh.watchLayerHistory();
  if (reason === "moved") visit(0);
  await vi.runAllTimersAsync();
  expect(history.go).not.toHaveBeenCalled();
});

it("uses the saved depth without the Navigation API", async () => {
  const fresh = await reload(2);
  Object.assign(window, { navigation: undefined });
  stop = fresh.watchLayerHistory();
  await vi.runAllTimersAsync();
  expect(history.go).toHaveBeenCalledExactlyOnceWith(-2);
});

it("keeps the restored form when a question above it was abandoned", async () => {
  const fresh = await reload(2);
  stop = fresh.watchLayerHistory();
  const close = vi.fn(() => release());
  const release = fresh.trackBack(close);
  await vi.runAllTimersAsync();
  expect(index).toBe(3);
  expect(close).not.toHaveBeenCalled();
  visit(2);
  await vi.runAllTimersAsync();
  expect(close).toHaveBeenCalledOnce();
  expect(index).toBe(1);
});

it.each(["timeout", "cache"])("restores Back for a draft when recovery never lands (%s)", async reason => {
  const fresh = await reload(1);
  vi.mocked(history.go).mockImplementation(() => {});
  stop = fresh.watchLayerHistory();
  await vi.advanceTimersByTimeAsync(0);
  expect(history.go).toHaveBeenCalledExactlyOnceWith(-1);
  const close = vi.fn(() => release());
  const release = fresh.trackBack(close);
  const refresh = vi.fn();
  void fresh.afterBack(refresh);
  await vi.advanceTimersByTimeAsync(1);
  expect(refresh).not.toHaveBeenCalled();
  if (reason === "cache") {
    window.dispatchEvent(Object.assign(new Event("pagehide"), { persisted: true }));
    window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
    await vi.advanceTimersByTimeAsync(0);
  } else {
    await vi.advanceTimersByTimeAsync(2000);
  }
  expect(refresh).toHaveBeenCalledOnce();
  expect(close).not.toHaveBeenCalled();
  expect(history.state).toMatchObject({ ...base, overlayDepth: index - 1 });
  visit(index - 1);
  expect(close).toHaveBeenCalledOnce();
  await vi.runAllTimersAsync();
  const next = vi.fn(() => dismiss());
  const dismiss = fresh.trackBack(next);
  visit(index - 1);
  expect(next).toHaveBeenCalledOnce();
});

it("keeps Back working if the browser throws instead of traversing", async () => {
  const fresh = await reload(1);
  vi.mocked(history.go).mockImplementation(() => { throw new DOMException("Denied", "SecurityError"); });
  stop = fresh.watchLayerHistory();
  await vi.runAllTimersAsync();
  const close = vi.fn(() => release());
  const release = fresh.trackBack(close);
  visit(index - 1);
  expect(close).toHaveBeenCalledOnce();
});

it("cancels a scheduled inspection when the page is hidden", async () => {
  const fresh = await reload(1);
  stop = fresh.watchLayerHistory();
  window.dispatchEvent(new Event("pagehide"));
  window.dispatchEvent(new Event("pageshow"));
  await vi.runAllTimersAsync();
  expect(history.go).not.toHaveBeenCalled();
});

it("opens a replacement panel across reload recovery and a menu's delayed Back", async () => {
  const fresh = await reload(1);
  stop = fresh.watchLayerHistory();
  await vi.advanceTimersByTimeAsync(0);
  const menu = vi.fn();
  const dismissMenu = fresh.trackBack(menu);
  await vi.runAllTimersAsync();
  expect(menu).not.toHaveBeenCalled();
  expect(index).toBe(2);

  dismissMenu();
  await Promise.resolve();
  expect(history.back).toHaveBeenCalledOnce();
  const close = vi.fn(() => release());
  const release = fresh.trackBack(close);
  await vi.runAllTimersAsync();
  expect(close).not.toHaveBeenCalled();
  expect(index).toBe(2);
  expect(history.state).toMatchObject({ ...base, overlayDepth: 1 });
  visit(index - 1);
  await vi.runAllTimersAsync();
  expect(close).toHaveBeenCalledOnce();
  expect(history.state).toEqual(base);
  visit(index - 1);
  expect(index).toBe(0);
});
