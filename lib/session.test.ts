import { jar, set } from "./testing/cookies";
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { endSession, getSession, startSession } from "./session";
import { POST as local } from "@/app/api/auth/local/route";
vi.mock("./state", () => ({ readState: async () => ({ people: [], groups: [] }) }));


beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", randomBytes(32).toString("hex"));
  vi.stubEnv("NODE_ENV", "production");
});

afterEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

test("the signed session expires, normalizes email and can be cleared", async () => {
  vi.useFakeTimers();
  await startSession("A@example.test");
  expect(set).toHaveBeenCalledWith(expect.any(String), expect.any(String), expect.objectContaining({
    httpOnly: true, secure: true, sameSite: "lax", path: "/",
  }));
  expect(await getSession()).toMatchObject({ email: "a@example.test" });
  vi.advanceTimersByTime(401 * 86400000);
  expect(await getSession()).toBeNull();
  await startSession("a@example.test");
  await endSession();
  expect(await getSession()).toBeNull();
});

test("rejects malformed, modified and foreign sessions", async () => {
  await startSession("a@example.test");
  const [[name, value]] = jar;
  for (const bad of ["invalid", "x" + value, value + "x", value + ".extra"]) {
    jar.set(name, bad);
    expect(await getSession()).toBeNull();
  }
  jar.set(name, value);
  vi.stubEnv("SESSION_SECRET", randomBytes(32).toString("hex"));
  expect(await getSession()).toBeNull();
});

test("local sign-in is unavailable outside development", async () => {
  vi.stubEnv("LOCAL_DATA_DIR", ".data");
  const request = new Request("https://example.test/api/auth/local", { method: "POST" });
  expect((await local(request)).status).toBe(404);
  expect(set).not.toHaveBeenCalled();
});
