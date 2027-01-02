import { afterEach, beforeEach, expect, it, vi } from "vitest";
let trackBack: typeof import("./track-back").trackBack;
let afterBack: typeof import("./track-back").afterBack;
let closeForLink: typeof import("./track-back").closeForLink;

beforeEach(async () => {
  vi.resetModules();
  ({ trackBack, afterBack, closeForLink } = await import("./track-back"));
  vi.stubGlobal("window", Object.assign(new EventTarget(), { scrollX: 0, scrollY: 0, scrollTo: vi.fn() }));
  vi.stubGlobal("requestAnimationFrame", (run: () => void) => { setTimeout(run); });
  vi.stubGlobal("history", {
    state: null,
    pushState: vi.fn(function (this: History, state) { Object.assign(this, { state }); }),
    replaceState: vi.fn(function (this: History, state) { Object.assign(this, { state }); }),
    back: vi.fn(),
    go: vi.fn(),
  });
});

afterEach(() => {
  vi.stubGlobal("requestAnimationFrame", vi.fn());
  window.dispatchEvent(new Event("popstate"));
  vi.unstubAllGlobals();
});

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
  const below = vi.fn(() => release());
  const release = trackBack(below);
  Object.assign(history, { state: { page: 1 } });
  const closeTop = trackBack(vi.fn());
  const entry = vi.mocked(history.replaceState).mock.lastCall![0];
  closeTop();
  await Promise.resolve();
  expect(history.back).toHaveBeenCalledOnce();
  pop(entry);
  expect(below).not.toHaveBeenCalled();
  expect(entry).toMatchObject({ page: 1 });
  pop(null);
  expect(below).toHaveBeenCalledOnce();
});

it("refreshes only after the closing step back has arrived", async () => {
  const release = trackBack(vi.fn());
  const refresh = vi.fn();
  void afterBack(refresh);
  release();
  await new Promise(done => setTimeout(done, 20));
  expect(history.back).toHaveBeenCalledOnce();
  expect(refresh).not.toHaveBeenCalled();
  pop(null);
  await Promise.resolve();
  await Promise.resolve();
  expect(refresh).toHaveBeenCalledOnce();
});

it("refreshes when Back itself closed the panel, or nothing was open", async () => {
  const refresh = vi.fn();
  const release = trackBack(() => release());
  pop(null);
  await afterBack(refresh);
  expect(history.back).not.toHaveBeenCalled();
  await afterBack(refresh);
  expect(refresh).toHaveBeenCalledTimes(2);
});

it.each(["our own step back", "the Back button"])("keeps the page where it was scrolled to after %s", async way => {
  const release = trackBack(() => release());
  Object.assign(window, { scrollY: 1500 });
  if (way === "our own step back") {
    release();
    await Promise.resolve();
  }
  pop(null);
  Object.assign(window, { scrollY: 500 });
  await new Promise(done => setTimeout(done, 5));
  expect(window.scrollTo).toHaveBeenCalledExactlyOnceWith({ left: 0, top: 1500, behavior: "instant" });
});

it("leaves the scroll to the browser when a link closes the menu", async () => {
  closeForLink(trackBack(vi.fn()));
  await Promise.resolve();
  pop(null);
  await new Promise(done => setTimeout(done, 5));
  expect(window.scrollTo).not.toHaveBeenCalled();
});

it("keeps the background still when Back opens the discard question or returns to editing", async () => {
  vi.stubGlobal("requestAnimationFrame", (run: () => void) => run());
  Object.assign(window, { scrollY: 622 });
  const release = trackBack(vi.fn());
  for (const top of [622, 740]) {
    Object.assign(window, { scrollY: top });
    window.dispatchEvent(new Event("scroll"));
    Object.assign(window, { scrollY: 0 });
    pop(null);
    expect(window.scrollTo).toHaveBeenLastCalledWith({ left: 0, top, behavior: "instant" });
  }
  release();
  await Promise.resolve();
  pop(null);
});

it("keeps the viewer when its sheet closes after the page was reloaded with the viewer open", async () => {
  Object.assign(history, { state: { overlay: 1 } });
  vi.resetModules();
  const fresh = await import("./track-back");
  const viewer = vi.fn();
  const release = fresh.trackBack(viewer);
  const first = history.state;
  fresh.trackBack(vi.fn())();
  await Promise.resolve();
  expect(history.back).toHaveBeenCalledOnce();
  pop(first);
  expect(viewer).not.toHaveBeenCalled();
  release();
  await new Promise(done => setTimeout(done, 5));
});

it("keeps the step that opens again while Back closes the question above it", async () => {
  const entries: unknown[] = [null];
  vi.mocked(history.pushState).mockImplementation(state => { Object.assign(history, { state }); entries.push(state); });
  function pressBack() { entries.pop(); pop(entries.at(-1)); }
  const message = vi.fn(() => closeMessage());
  let closeMessage = () => {};
  const question = vi.fn(() => { closeQuestion(); closeMessage = trackBack(message); });
  const closeQuestion = trackBack(question);
  pressBack();
  await Promise.resolve();
  expect(question).toHaveBeenCalledOnce();
  expect(message).not.toHaveBeenCalled();
  expect(entries).toHaveLength(2);
  pressBack();
  await Promise.resolve();
  expect(message).toHaveBeenCalledOnce();
  expect(entries).toHaveLength(1);
  expect(history.back).not.toHaveBeenCalled();
  await new Promise(done => setTimeout(done));
});

it("keeps the history in order when Back answers a question and the screen below opens a step", async () => {
  const entries: unknown[] = [null];
  vi.mocked(history.pushState).mockImplementation(state => { Object.assign(history, { state }); entries.push(state); });
  vi.mocked(history.replaceState).mockImplementation(state => { Object.assign(history, { state }); entries[entries.length - 1] = state; });
  async function pressBack() { entries.pop(); pop(entries.at(-1)); await Promise.resolve(); }
  let question = true;
  let closeMessage: (() => void) | undefined;
  const asked = vi.fn();
  // The screen has the only step: its question is part of it and resumes the message.
  trackBack(() => {
    if (!question) { question = true; asked(); return; }
    question = false;
    closeMessage = trackBack(() => closeMessage?.());
  });
  const screen = entries.at(-1);
  await pressBack();
  expect(closeMessage).toBeDefined();
  expect(entries).toEqual([null, screen, expect.objectContaining({ overlay: expect.any(Number) })]);
  expect(entries[2]).not.toEqual(screen);
  await pressBack();
  expect(entries).toEqual([null, screen]);
  expect(asked).not.toHaveBeenCalled();
  await pressBack();
  expect(asked).toHaveBeenCalledOnce();
  expect(entries).toEqual([null, screen]);
  await new Promise(done => setTimeout(done));
});

it("returns to the remembered place when the page closes its step, also below a question", async () => {
  const place = { top: 900, behavior: "instant" } as const;
  const closeWorkout = trackBack(vi.fn(), place);
  const closeQuestion = trackBack(vi.fn());
  closeQuestion();
  closeWorkout();
  await Promise.resolve();
  expect(history.go).toHaveBeenCalledWith(-2);
  pop(null);
  await new Promise(done => setTimeout(done));
  expect(window.scrollTo).toHaveBeenCalledWith(place);
});

it.each([1, 2])("adds %i new panels only after the browser finishes closing the menu", async count => {
  vi.stubGlobal("requestAnimationFrame", vi.fn());
  const entries: unknown[] = [null];
  let index = 0;
  vi.mocked(history.pushState).mockImplementation(state => {
    entries.splice(++index, Infinity, state);
    Object.assign(history, { state });
  });
  let land!: () => void;
  vi.mocked(history.back).mockImplementation(() => {
    const destination = index - 1;
    land = () => pop(entries[index = destination]);
  });
  const admin = vi.fn(() => release());
  const release = trackBack(admin);
  trackBack(vi.fn())();
  await Promise.resolve();
  const panels = Array.from({ length: count }, () => {
    const dismiss = vi.fn(() => close());
    const close = trackBack(dismiss);
    return dismiss;
  });
  expect(index).toBe(2);
  expect(history.replaceState).not.toHaveBeenCalled();
  land();
  expect(index).toBe(1 + count);
  for (const dismiss of panels.reverse()) {
    expect(dismiss).not.toHaveBeenCalled();
    pop(entries[--index]);
    expect(dismiss).toHaveBeenCalledOnce();
  }
  expect(admin).not.toHaveBeenCalled();
  pop(entries[--index]);
  expect(admin).toHaveBeenCalledOnce();
});

it("drops a waiting panel closed before the menu's Back lands", async () => {
  trackBack(vi.fn())();
  await Promise.resolve();
  trackBack(vi.fn())();
  await Promise.resolve();
  pop(null);
  expect(history.pushState).toHaveBeenCalledOnce();
  expect(history.back).toHaveBeenCalledOnce();
});

it("installs a waiting panel and releases refresh after one second without popstate", async () => {
  vi.useFakeTimers();
  try {
    trackBack(vi.fn())();
    await Promise.resolve();
    const menu = history.state;
    const refresh = vi.fn();
    void afterBack(refresh);
    const dismiss = vi.fn(() => close());
    const close = trackBack(dismiss);
    await vi.advanceTimersByTimeAsync(999);
    expect(history.pushState).toHaveBeenCalledOnce();
    expect(refresh).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(history.pushState).toHaveBeenCalledTimes(2);
    expect(refresh).toHaveBeenCalledOnce();
    pop(menu);
    expect(dismiss).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});
