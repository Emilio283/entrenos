import { afterEach, expect, it, vi } from "vitest";
import { refreshIfReachable } from "./use-refresh";

vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));
afterEach(() => vi.unstubAllGlobals());

it("refreshes once the server answers", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response()));
  const refresh = vi.fn();
  await refreshIfReachable(refresh);
  expect(refresh).toHaveBeenCalledOnce();
});

it("keeps the page as it is without an answer", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
  const refresh = vi.fn();
  await refreshIfReachable(refresh);
  expect(refresh).not.toHaveBeenCalled();
});
