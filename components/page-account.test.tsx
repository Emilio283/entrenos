import { afterEach, expect, test, vi } from "vitest";

const refresh = vi.hoisted(() => vi.fn(async () => undefined));
const refused = vi.hoisted(() => ({ call: undefined as undefined | ((probe?: boolean) => boolean) }));
vi.mock("react", async original => ({ ...await original<typeof import("react")>(), useEffect: vi.fn(), useLayoutEffect: (run: () => void) => { run(); } }));
vi.mock("./ui/use-refresh", async original => ({ ...await original<typeof import("./ui/use-refresh")>(), useRefresh: () => refresh }));
vi.mock("@/lib/client/page-fetch", () => ({
  pageFetch: (_fetch: unknown, _account: string, call: (probe?: boolean) => boolean) => { refused.call = call; return vi.fn(); },
}));
import { PageAccount } from "./page-account";

afterEach(() => { vi.unstubAllGlobals(); refresh.mockClear(); });

test.each([true, false])("a refused save keeps the page only for a draft on screen: %s", visible => {
  const draft = { getClientRects: () => visible ? [{}] : [] };
  vi.stubGlobal("window", { fetch: vi.fn() });
  vi.stubGlobal("document", { addEventListener: vi.fn(), querySelector: () => draft, querySelectorAll: () => [draft] });
  PageAccount({ account: "a" });
  expect(refused.call?.()).toBe(visible);
  expect(refresh).toHaveBeenCalledOnce();
});
