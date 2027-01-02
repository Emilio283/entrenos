import { requestHeaders } from "./testing/cookies";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { endSession, getSession, pageAccount, startSession } from "./session";
import { pageFetch } from "./client/page-fetch";
import { readState, updateState } from "./state";
import { POST as comment } from "@/app/api/groups/[group]/workouts/[id]/comments/route";
import { changeRole } from "@/app/g/[group]/admin/actions";

vi.mock("./state", () => ({ readState: vi.fn(), updateState: vi.fn(), HOME_GROUP: "g" }));

const origin = "https://example.test";
const stale = vi.fn(() => false);

beforeEach(async () => {
  vi.stubEnv("SESSION_SECRET", "test");
  vi.stubGlobal("location", new URL(origin));
  vi.mocked(readState).mockResolvedValue({
    people: ["a", "b"].map(id => ({ id, name: id, email: id + "@example.test", joined: true, photo: null, language: null, theme: null, messages: {} })),
    groups: [{ id: "g", name: "group", admins: ["a", "b"], people: ["a", "b"].map(id => ({ id, name: id })), types: [] }],
    workouts: [],
  });
  await startSession("a@example.test");
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function page(email: string, send: typeof fetch) {
  return pageFetch(async (url, init) => {
    const header = new Headers(init?.headers).get("x-page-account");
    if (header) requestHeaders.set("x-page-account", header);
    else requestHeaders.delete("x-page-account");
    return send(url, init);
  }, pageAccount(email), stale);
}

test("the same address keeps access after linking a profile or renewing the cookie", async () => {
  requestHeaders.set("x-page-account", pageAccount(" A@Example.Test "));
  expect(await getSession()).toMatchObject({ email: "a@example.test" });
  await startSession("a@example.test", { id: "a", name: "Ada" });
  expect(await getSession()).toMatchObject({ email: "a@example.test" });
});

test("a comment cannot be published as a different member of the same group", async () => {
  const send = page("a@example.test", (url, init) => comment(new Request(new URL(String(url), origin), init),
    { params: Promise.resolve({ group: "g", id: "p" }) }));
  await startSession("b@example.test", { id: "b" });
  const response = await send("/api/groups/g/workouts/p/comments", { method: "POST", body: JSON.stringify({ text: "draft", id: "x" }) });
  expect(response.status).toBe(401);
  expect(stale).toHaveBeenCalledOnce();
  expect(updateState).not.toHaveBeenCalled();
});

test("a stale server action returns its normal signed-out result without writing", async () => {
  const send = page("a@example.test", async () => Response.json(await changeRole("g", "a", "remove")));
  await startSession("b@example.test");
  const response = await send("/g/g/admin", { method: "POST", headers: { "Next-Action": "save" } });
  expect(response.status).toBe(200);
  expect(await response.json()).toBe("signed_out");
  expect(updateState).not.toHaveBeenCalled();
});

test.each([
  ["PUT", "/api/groups/g/workouts/p/reaction"],
  ["PATCH", "/api/groups/g/workouts/p"],
  ["DELETE", "/api/groups/g/workouts/p"],
  ["POST", "/api/photos/p/open"],
  ["POST", "/api/me/invitations"],
  ["PATCH", "/api/me/preferences"],
  ["POST", "/g/g/hoy/attach"],
])("blocks %s %s until the original account returns", async (method, path) => {
  const send = page("a@example.test", async (_, init) => (await getSession())
    ? new Response(init?.body) : new Response(null, { status: 401 }));
  const init = { method, body: "my draft" };
  await startSession("b@example.test");
  expect((await send(path, init)).status).toBe(401);
  await startSession("a@example.test", { id: "a" });
  expect(await (await send(path, init)).text()).toBe("my draft");
});

test("an expired background read leaves a draft mounted and refresh probes never recurse", async () => {
  stale.mockReturnValueOnce(true);
  const send = page("a@example.test", async () => new Response(null, { status: 401 }));
  await expect(send("/api/groups/g/workouts/p/comments")).rejects.toThrow("signed_out");
  expect((await send("/api/me/bell", { cache: "no-store" })).status).toBe(401);
  expect(stale).toHaveBeenCalledWith(true);
});

test("sign-out and sign-in bypass the old stamp and a refreshed page follows the new login", async () => {
  const old = page("a@example.test", async url => {
    expect(requestHeaders.has("x-page-account")).toBe(false);
    if (url === "/api/auth/logout") await endSession();
    else await startSession("b@example.test");
    return new Response();
  });
  await old("/api/auth/logout", { method: "POST" });
  await old("/api/auth/local", { method: "POST" });
  const read = async () => Response.json((await getSession())?.email ?? null);
  for (const email of ["", "b@example.test"]) {
    const result = await page(email, read)("/api/me/bell");
    expect(await result.json()).toBe("b@example.test");
  }
  expect(await (await page("a@example.test", read)("/api/me/bell")).json()).toBeNull();
});

test("keeps other origins and navigation untouched", async () => {
  const fetch = vi.fn(async () => new Response());
  const request = pageFetch(fetch, "account", stale);
  for (const url of ["https://elsewhere.test/api/me", "/g/g"]) {
    await request(url);
    expect(fetch).toHaveBeenLastCalledWith(url, undefined);
  }
});
