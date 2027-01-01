import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { closeForLink, trackBack } from "./track-back";

beforeEach(() => {
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("history", {
    state: null,
    pushState: vi.fn(function (this: History, state) { Object.assign(this, { state }); }),
    back: vi.fn(),
    go: vi.fn(),
  });
});

afterEach(() => vi.unstubAllGlobals());

function pop(state: unknown) {
  Object.assign(history, { state });
  window.dispatchEvent(new Event("popstate"));
}

it("reuses a menu entry and keeps the viewer when its sheet closes", async () => {
  const viewer = vi.fn();
  const release = trackBack(viewer);
  const first = history.state;
  trackBack(vi.fn())();
  const sheet = vi.fn(() => closeSheet());
  const closeSheet = trackBack(sheet);
  await Promise.resolve();
  expect(history.pushState).toHaveBeenCalledTimes(2);
  pop(first);
  await Promise.resolve();
  expect(sheet).toHaveBeenCalledOnce();
  expect(viewer).not.toHaveBeenCalled();
  expect(history.back).not.toHaveBeenCalled();
  release();
  await Promise.resolve();
  expect(history.back).toHaveBeenCalledOnce();
});

it("restores Back while a busy sheet refuses dismissal", async () => {
  let busy = true;
  const dismiss = vi.fn(() => { if (!busy) release(); });
  const release = trackBack(dismiss);
  const entry = history.state;
  pop(null);
  expect(history.state).toEqual(entry);
  busy = false;
  pop(null);
  await Promise.resolve();
  expect(dismiss).toHaveBeenCalledTimes(2);
  expect(history.back).not.toHaveBeenCalled();
});

it("ignores unrelated history entries and a programmatic return to the viewer", async () => {
  const viewer = vi.fn();
  const release = trackBack(viewer);
  const first = history.state;
  trackBack(vi.fn())();
  await Promise.resolve();
  pop(first);
  pop({ overlay: -1 });
  expect(viewer).not.toHaveBeenCalled();
  release();
  await Promise.resolve();
});

it("leaves the history alone when a link closes the menu", async () => {
  closeForLink(trackBack(vi.fn()));
  await Promise.resolve();
  expect(history.back).not.toHaveBeenCalled();
  trackBack(vi.fn())();
  await Promise.resolve();
  expect(history.back).toHaveBeenCalledOnce();
});

it("keeps the sheet below open when a page refresh replaced its history entry", async () => {
  const below = vi.fn();
  const release = trackBack(below);
  Object.assign(history, { state: null });
  const closeTop = trackBack(vi.fn());
  closeTop();
  await Promise.resolve();
  expect(history.back).toHaveBeenCalledOnce();
  pop(null);
  expect(below).not.toHaveBeenCalled();
  pop(null);
  expect(below).toHaveBeenCalledOnce();
  release();
  await Promise.resolve();
});
