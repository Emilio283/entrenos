import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { GroupProvider } from "./context";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("react", async original => ({
  ...await original<typeof import("react")>(),
  useEffect: (start: () => void) => start(),
}));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  refresh.mockClear();
});

it.each([false, true])("resumes the group page with draft visibility %s", async visible => {
  vi.useFakeTimers();
  const draft = { getClientRects: () => visible ? [{}] : [] };
  vi.stubGlobal("document", Object.assign(new EventTarget(), {
    visibilityState: "visible", querySelector: () => draft, querySelectorAll: () => [draft],
  }));
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response()));
  const me = { id: "a", name: "Ari", joined: true, photo: null };
  const group = { id: "g", name: "Club", me, members: [me], history: [me], types: [], today: "2027-01-01" };
  renderToStaticMarkup(<GroupProvider group={group}>{null}</GroupProvider>);
  document.dispatchEvent(new Event("visibilitychange"));
  await vi.runAllTimersAsync();
  expect(refresh).toHaveBeenCalledTimes(visible ? 0 : 1);
});
