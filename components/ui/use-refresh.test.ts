import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { refreshIfReachable } from "./use-refresh";

vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));
const querySelectorAll = vi.fn();
beforeEach(() => {
  querySelectorAll.mockReturnValue([]);
  vi.stubGlobal("document", { querySelectorAll, querySelector: (selector: string) => querySelectorAll(selector)[0] ?? null });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("refreshes once the server answers", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response()));
  const refresh = vi.fn();
  await refreshIfReachable(refresh);
  expect(refresh).toHaveBeenCalledOnce();
});

it("keeps the page as it is without an answer", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
  const refresh = vi.fn();
  expect(await refreshIfReachable(refresh)).toBe(false);
  expect(refresh).not.toHaveBeenCalled();
});

it.each([[200, 1], [401, 1], [403, 1], [500, 0], [503, 0]])("with a %i from the server refreshes %i times", async (status, times) => {
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status }));
  vi.stubGlobal("fetch", fetch);
  const refresh = vi.fn();
  expect(await refreshIfReachable(refresh)).toBe(times === 1);
  expect(fetch).toHaveBeenCalledWith("/api/me/bell", expect.objectContaining({ cache: "no-store", signal: expect.any(AbortSignal) }));
  expect(refresh).toHaveBeenCalledTimes(times);
});

it("leaves unsaved work alone when it refreshes by itself, also work begun while it asked", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response()));
  const refresh = vi.fn();
  const pending = refreshIfReachable(refresh, { keepDraft: true });
  await Promise.resolve();
  querySelectorAll.mockReturnValue([{ getClientRects: () => [{}] }]);
  await vi.runAllTimersAsync();
  await pending;
  expect(querySelectorAll).toHaveBeenCalledWith("[data-draft]");
  expect(refresh).not.toHaveBeenCalled();
});

it("shows the result of an action while another workout waits unsaved", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response()));
  querySelectorAll.mockReturnValue([{ getClientRects: () => [{}] }]);
  const refresh = vi.fn();
  await refreshIfReachable(refresh);
  expect(refresh).toHaveBeenCalledOnce();
});

it("waits for the user to finish with their text before removing a refused post", async () => {
  const refresh = vi.fn();
  let check!: () => void;
  const disconnect = vi.fn();
  vi.stubGlobal("MutationObserver", class {
    constructor(callback: () => void) { check = callback; }
    observe() {}
    disconnect = disconnect;
  });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response()));
  querySelectorAll.mockReturnValue([{ getClientRects: () => [{}] }]);
  await refreshIfReachable(refresh, { afterDraft: true });
  check();
  expect(refresh).not.toHaveBeenCalled();
  querySelectorAll.mockReturnValue([{ getClientRects: () => [] }]);
  check();
  expect(disconnect).toHaveBeenCalledOnce();
  await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
});

it("protects a visible draft after a hidden one", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response()));
  querySelectorAll.mockReturnValue([{ getClientRects: () => [] }, { getClientRects: () => [{}] }]);
  const refresh = vi.fn();
  await refreshIfReachable(refresh, { keepDraft: true });
  expect(refresh).not.toHaveBeenCalled();
});

it("ignores a draft in a hidden Activity", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response()));
  querySelectorAll.mockReturnValue([{ getClientRects: () => [] }]);
  const refresh = vi.fn();
  await refreshIfReachable(refresh, { keepDraft: true });
  expect(refresh).toHaveBeenCalledOnce();
});
