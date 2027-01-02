import { renderToStaticMarkup } from "react-dom/server";
import { answerInvitation } from "./answer";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { BellProvider, type useInvitations } from "./bell";

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => router }));
vi.mock("../group/phone-only", () => ({ useDesktop: () => false }));

const initial = ["one", "two"].map(id => ({ id, group: id, by: "Ana", total: 1, count: 0, deferred: false }));
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

type Controls = NonNullable<ReturnType<typeof useInvitations>>;

function testPage(hidden = true) {
  const doc = Object.assign(new EventTarget(), { hidden });
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", Object.assign(new EventTarget(), { document: doc, HTMLIFrameElement: class {}, setInterval, clearInterval }));
  const host = Object.assign(new EventTarget(), { nodeType: 1, tagName: "DIV", ownerDocument: doc });
  const root = createRoot(host as unknown as HTMLElement);
  return { doc, root };
}

async function attempt(action: "accept" | "decline", status: object | null,
  refresh?: (fetch: ReturnType<typeof vi.fn>, controls: () => Controls) => Promise<void>) {
  const { doc, root } = testPage();
  let controls!: Controls;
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
    if (refresh) {
      doc.hidden = false;
      await refresh(fetch, () => controls);
      expect(fetch.mock.calls.filter(([, init]) => init.method === "POST")).toHaveLength(1);
    }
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

it.each(["joined", "withdrawn", "unknown"])("checks a missing invitation once after losing both responses: %s", async outcome => {
  await attempt("accept", null, async (fetch, controls) => {
    const joined = { group: "club", person: "me", pending: false };
    const check = "/api/me/invitations?id=two";
    const list = { unread: 0, invitations: [initial[0]] };
    fetch.mockImplementation(async url => {
      if (url === "/api/me/bell") return Response.json(list);
      if (outcome === "unknown") throw new TypeError("offline");
      return Response.json(outcome === "joined" ? joined : { pending: false });
    });
    const refresh = () => act(async () => { window.dispatchEvent(new Event("focus")); });
    await refresh();
    await refresh();
    expect(fetch.mock.calls.filter(([url]) => url === check)).toHaveLength(2);
    expect(controls().invitations).toEqual(list.invitations);
    expect(renderToStaticMarkup(controls().feedback("one"))).toBe("");
    const address = renderToStaticMarkup(controls().linked("two"));
    expect(address.includes("no longer active")).toBe(outcome === "withdrawn");
    if (outcome === "joined") {
      expect(router.push).toHaveBeenCalledOnce();
      expect(router.push).toHaveBeenCalledWith("/g/club");
      expect(controls().error).toBeUndefined();
    } else if (outcome === "withdrawn") {
      expect(router.push).not.toHaveBeenCalled();
      expect(controls().error).toBe("inactive");
      expect(renderToStaticMarkup(controls().feedback())).toContain("two · ");
    } else {
      expect(router.push).not.toHaveBeenCalled();
      expect(controls().error).toBe("failed");
      expect(address).toContain("Try again");
      const feedback = controls().feedback();
      expect(renderToStaticMarkup(feedback)).toContain("Try again");
      fetch.mockResolvedValueOnce(Response.json(joined));
      if (feedback && typeof feedback === "object" && "props" in feedback)
        await act(async () => { await (feedback.props as { retry: () => void }).retry(); });
      expect(router.push).toHaveBeenCalledWith("/g/club");
    }
  });
});

it("keeps Retry available on an empty list past the normal six-second timeout", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    await attempt("accept", null, async (fetch, controls) => {
      fetch.mockImplementation(async url => url === "/api/me/bell"
        ? Response.json({ unread: 0 }) : new Response(null, { status: 503 }));
      await act(async () => { window.dispatchEvent(new Event("focus")); });
      act(() => { vi.advanceTimersByTime(7000); });
      expect(controls().invitations).toEqual([]);
      expect(renderToStaticMarkup(controls().feedback())).toContain("Try again");
      expect(renderToStaticMarkup(controls().linked("two"))).toContain("Try again");
      expect(router.push).not.toHaveBeenCalled();
    });
  } finally {
    vi.useRealTimers();
  }
});

it("does not call a group address inactive while membership is being checked", async () => {
  await attempt("accept", null, async (fetch, controls) => {
    const pending = Promise.withResolvers<Response>();
    fetch.mockImplementation(async url => url === "/api/me/bell"
      ? Response.json({ unread: 0 }) : pending.promise);
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    const address = () => renderToStaticMarkup(controls().linked("two"));
    expect(controls().busy).toBe(true);
    expect(address()).not.toContain("no longer active");
    await act(async () => pending.resolve(Response.json({ group: "club", person: "me", pending: false })));
    expect(router.push).toHaveBeenCalledWith("/g/club");
    expect(address()).not.toContain("no longer active");
    expect(address()).not.toContain("Try again");
  });
});

it.each(["withdrawn", "joined", "unreachable"])("checks a disappearing group link without an accept: %s", async outcome => {
  const { root } = testPage(false);
  const check = Promise.withResolvers<Response>();
  const fetch = vi.fn(async (url: string) => url === "/api/me/bell"
    ? Response.json({ unread: 0, invitations: [initial[0]] }) : check.promise);
  vi.stubGlobal("fetch", fetch);
  let notice: ReactNode;
  function Message({ view }: { view: React.JSX.Element }) {
    notice = view.type(view.props);
    return null;
  }
  function Page() {
    const controls = BellProvider({ person: "me", today: "2027-01-01", initial, children: null }).props.value;
    const linked = controls.linked("two").props.children[0];
    return linked && !controls.invitations.some((i: { id: string }) => i.id === "two") ? <Message view={linked} /> : null;
  }
  try {
    await act(async () => root.render(<Page />));
    expect(renderToStaticMarkup(notice)).not.toMatch(/Try again|no longer active/);
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    await act(async () => check.resolve(outcome === "unreachable" ? new Response(null, { status: 503 }) :
      Response.json({ pending: false, group: outcome === "joined" ? "club" : undefined, person: "me" })));
    expect(fetch.mock.calls.filter(([url]) => url === "/api/me/invitations?id=two")).toHaveLength(1);
    const html = renderToStaticMarkup(notice);
    expect(html.includes("no longer active")).toBe(outcome === "withdrawn");
    expect(html.includes("Try again")).toBe(outcome === "unreachable");
    if (outcome === "joined") expect(router.push).toHaveBeenCalledWith("/g/club");
    else expect(router.push).not.toHaveBeenCalled();
  } finally {
    act(() => root.unmount());
  }
});
