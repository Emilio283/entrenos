import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { refreshIfReachable } from "./use-refresh";

vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));
const querySelector = vi.fn();
beforeEach(() => {
  querySelector.mockReturnValue(null);
  vi.stubGlobal("document", { querySelector });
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
  querySelector.mockReturnValue({});
  await vi.runAllTimersAsync();
  await pending;
  expect(querySelector).toHaveBeenCalledWith("[data-draft]");
  expect(refresh).not.toHaveBeenCalled();
});

it("shows the result of an action while another workout waits unsaved", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response()));
  querySelector.mockReturnValue({});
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
  querySelector.mockReturnValue({});
  await refreshIfReachable(refresh, { afterDraft: true });
  check();
  expect(refresh).not.toHaveBeenCalled();
  querySelector.mockReturnValue(null);
  check();
  expect(disconnect).toHaveBeenCalledOnce();
  await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
});
