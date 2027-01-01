import "./testing/cookies";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST as login } from "@/app/api/auth/local/route";
import { POST as logout } from "@/app/api/auth/logout/route";
import { requireMember } from "./access";
import { getSession } from "./session";
import { HOME_GROUP, readState, updateState } from "./state";

vi.mock("@vercel/blob", () => ({}));

const origin = "https://example.test";
const address = "sample-0@example.test";
let folder: string;

function request(email: string, source = origin) {
  return new Request(origin + "/api/auth/local", {
    method: "POST",
    headers: { origin: source },
    body: new URLSearchParams({ email, returnTo: "//outside.test" }),
  });
}

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "entrenos-login-"));
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("LOCAL_DATA_DIR", folder);
  vi.stubEnv("SESSION_SECRET", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(folder, { recursive: true });
});

test("local login marks first entry and the same cookie loses access after removal", async () => {
  await updateState((state) => ({
    ...state,
    people: state.people.map((person, index) => index ? person : { ...person, email: address }),
  }));
  const response = await login(request(address));
  expect(response.headers.get("location")).toBe(origin + "/");
  expect((await readState()).people[0].joined).toBe(true);
  await expect(requireMember(HOME_GROUP, "route")).resolves.toMatchObject({ me: { joined: true } });
  await updateState((state) => ({
    ...state,
    groups: state.groups.map((group) => ({ ...group, people: [] })),
  }));
  await expect(requireMember(HOME_GROUP, "route")).rejects.toMatchObject({ status: 403 });
  expect(await getSession()).toEqual({ email: address });
  await logout(new Request(origin + "/api/auth/logout", { method: "POST", headers: { origin } }));
  await expect(requireMember(HOME_GROUP, "route")).rejects.toMatchObject({ status: 401 });
});

test("local login refuses other addresses and origins", async () => {
  expect((await login(request("unlisted@example.test"))).status).toBe(403);
  expect((await login(request(address, "https://outside.test"))).status).toBe(403);
  expect(await getSession()).toBeNull();
});
