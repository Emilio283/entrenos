import { renderToStaticMarkup } from "react-dom/server";
import { answerInvitation } from "./answer";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { BellProvider, type useInvitations } from "./bell";

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => router }));
vi.mock("../group/phone-only", () => ({ useDesktop: () => false }));

const initial = ["one", "two"].map(id => ({ id, group: id, by: "Ana", total: 1, count: 0, deferred: false }));
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

async function attempt(action: "accept" | "decline", status: object | null) {
  const doc = Object.assign(new EventTarget(), { hidden: true });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", Object.assign(new EventTarget(), { document: doc, HTMLIFrameElement: class {}, setInterval, clearInterval }));
  const host = Object.assign(new EventTarget(), { nodeType: 1, tagName: "DIV", ownerDocument: doc });
  const root = createRoot(host as unknown as HTMLElement);
  let controls!: NonNullable<ReturnType<typeof useInvitations>>;
  const fetch = vi.fn().mockRejectedValueOnce(new TypeError("lost answer"))
    .mockResolvedValueOnce(status ? Response.json(status) : new Response(null, { status: 503 }));
  vi.stubGlobal("fetch", fetch);
  function Page() {
    controls = BellProvider({ person: "me", today: "2027-01-01", initial, children: null }).props.value;
    return null;
  }
  try {
    act(() => root.render(<Page />));
    await act(async () => { await controls.answer("two", action); });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[0][1].method).toBe("POST");
    expect(fetch.mock.calls[1][1]?.method ?? "GET").toBe("GET");
    return controls;
  } finally {
    act(() => root.unmount());
  }
}

it("opens the confirmed group after a lost acceptance without sending a second answer", async () => {
  const result = await attempt("accept", { group: "club", person: "me", pending: false });
  expect(router.push).toHaveBeenCalledWith("/g/club");
  expect(result.invitations).toEqual([initial[0]]);
  expect(result.error).toBeUndefined();
});

it("does not call a completed decline inactive", async () => {
  const result = await attempt("decline", { pending: false });
  expect(result.error).toBeUndefined();
  expect(result.invitations).toEqual([initial[0]]);
  expect(router.push).not.toHaveBeenCalled();
});

it.each([{ pending: true }, null])("keeps a pending or unverified answer retryable (%j)", async status => {
  const result = await attempt("accept", status);
  expect(result.error).toBe("failed");
  expect(renderToStaticMarkup(result.feedback("one"))).toBe("");
  expect(renderToStaticMarkup(result.feedback("two"))).toContain("Try again");
  expect(result.invitations).toEqual(initial);
  expect(router.push).not.toHaveBeenCalled();
});

it("only shows inactive after a confirmed withdrawal", async () => {
  const result = await attempt("accept", { pending: false });
  expect(result.error).toBe("inactive");
  expect(renderToStaticMarkup(result.feedback("one"))).toBe("");
  expect(renderToStaticMarkup(result.feedback())).toContain("two · ");
  expect(result.invitations).toEqual([initial[0]]);
  expect(router.push).not.toHaveBeenCalled();
});

it("recovers the first visit and a changed profile without repeating either write", async () => {
  for (const action of ["accept", "link"] as const) {
    const status = action === "link" ? { pending: true, profile: true } : { pending: false, group: "g", person: "new" };
    const fetch = vi.fn().mockResolvedValueOnce(new Response("{")).mockResolvedValueOnce(Response.json(status));
    vi.stubGlobal("fetch", fetch);
    const result = await answerInvitation("i", action, "old");
    expect(result).toEqual(action === "link" ? { profile: true } : { group: "g", relinked: true });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenLastCalledWith("/api/me/invitations?id=i", expect.objectContaining({ cache: "no-store" }));
  }
});

it("does not probe or redirect after leaving a first-visit link", async () => {
  const controller = new AbortController();
  const fetch = vi.fn().mockRejectedValue(new Error("aborted"));
  vi.stubGlobal("fetch", fetch);
  const result = answerInvitation("one", "accept", undefined, controller.signal);
  controller.abort();
  await expect(result).rejects.toThrow("aborted");
  expect(fetch).toHaveBeenCalledOnce();
});
