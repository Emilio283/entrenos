import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fakeGoogle } from "@/lib/testing/google-storage";

let email: string | null;
let closed = "";
vi.mock("@vercel/oidc", () => ({ getVercelOidcToken: async () => "vercel" }));
vi.mock("@/lib/storage-move", () => ({ copyPhotos: vi.fn(), moveBack: vi.fn(), stayWithGoogle: vi.fn(), cancelMove: vi.fn(),
  comparePhotos: async () => {
    if (closed === "error") throw new Error("Google storage GET failed: 403");
    return { moved: true, back: closed === "back", wanted: 0, unused: 0, missing: [], different: 0 };
  } }));
vi.mock("@/lib/access", () => ({ currentAccount: async () => {
  if (closed) throw new Error("no state");
  return email && { email };
} }));
vi.mock("@/lib/session", () => ({ cookieEmail: async () => email }));

let google: ReturnType<typeof fakeGoogle>;
const check = async (origin = "https://example.test") => {
  const { POST } = await import("./route");
  const response = await POST(new Request("https://example.test/api/storage", { method: "POST", headers: { origin },
    body: new URLSearchParams({ action: "check" }) }));
  return { status: response.status, text: await response.text() };
};

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("GROUP_CREATORS", "creator@example.test");
  vi.spyOn(globalThis, "setTimeout").mockImplementation(((run: () => void) => setImmediate(run)) as never);
  email = "creator@example.test";
  closed = "";
  google = fakeGoogle();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test("opening the page does nothing, the button tries every step and leaves nothing behind", async () => {
  const { GET } = await import("./route");
  expect((await GET()).status).toBe(200);
  expect(google.calls).toEqual([]);
  const { text } = await check();
  expect(text).toContain("Everything works");
  expect(text.match(/: OK/g)).toHaveLength(8);
  expect(google.files.size).toBe(0);
  expect(google.calls.every(call => /^\w+ (test-|$)/.test(call))).toBe(true);
});

test("only a creator in production, from the page itself", async () => {
  const { GET } = await import("./route");
  expect((await check("https://other.test")).status).toBe(404);
  for (const other of ["friend@example.test", null]) {
    email = other;
    expect((await GET()).status).toBe(404);
    expect((await check()).status).toBe(404);
  }
  email = "creator@example.test";
  vi.stubEnv("VERCEL_ENV", "preview");
  expect((await check()).status).toBe(404);
  expect(google.calls).toEqual([]);
});

test("names the step that fails and Google's reason", async () => {
  google.signIn = false;
  expect((await check()).text).toMatch(/Sign in to Google: failed\. Google sign-in failed: 400 .*invalid_grant/);
  google.signIn = true;
  google.faults.push({ method: "PUT", path: "test-", status: 403 });
  const { text } = await check();
  expect(text).toContain("Not ready");
  expect(text).toContain("Sign in to Google: OK");
  expect(text).toContain("Write a test file: failed. Google storage PUT failed: 403 AccessDenied No permission");
  google.bucket = false;
  expect((await check()).text).toMatch(/Write a test file: failed/);
});

test.each([["back", "Go on with Google"], ["error", "Cancel the move"]])("opens for the creator when the storage is closed (%s)", async (state, offer) => {
  closed = state;
  const { GET } = await import("./route");
  expect(await (await GET()).text()).toContain(offer);
  email = "friend@example.test";
  expect((await GET()).status).toBe(404);
  email = null;
  expect((await GET()).status).toBe(404);
});
