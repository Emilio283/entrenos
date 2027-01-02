import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fakeGoogle } from "@/lib/testing/google-storage";

let email: string | null;
vi.mock("@vercel/oidc", () => ({ getVercelOidcToken: async () => "vercel" }));
vi.mock("@/lib/storage-move", () => ({ copyPhotos: vi.fn(), moveBack: vi.fn(),
  comparePhotos: async () => ({ moved: false, wanted: 0, unused: 0, missing: [], different: 0 }) }));
vi.mock("@/lib/access", () => ({ currentAccount: async () => email && { email } }));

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
  expect(text.match(/: OK/g)).toHaveLength(5);
  expect(google.files.size).toBe(0);
  expect(google.kept).toEqual([]);
  expect(google.calls.every(call => /^\w+ test-/.test(call))).toBe(true);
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
  expect(text).toContain("Write a test file: failed. Google storage PUT failed: 403");
  google.bucket = false;
  expect((await check()).text).toMatch(/Write a test file: failed/);
});
