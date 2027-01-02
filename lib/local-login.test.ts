import "./testing/cookies";
import { assignEmail } from "./domain/people";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST as login } from "@/app/api/auth/local/route";
import { POST as confirm } from "@/app/api/me/confirm/route";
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
  const pending = (await readState()).people[0];
  expect(pending.joined).toBe(false);
  expect(await getSession()).toBeNull();
  await confirm(new Request(origin + "/api/me/confirm", { method: "POST", headers: { origin },
    body: new URLSearchParams({ id: pending.id, name: "Alex", returnTo: "/" }) }));
  expect((await readState()).people[0]).toMatchObject({ name: "Alex", joined: true });
  await expect(requireMember(HOME_GROUP, "route")).resolves.toMatchObject({ me: { joined: true } });
  await updateState((state) => ({
    ...state,
    groups: state.groups.map((group) => ({ ...group, people: [] })),
  }));
  await expect(requireMember(HOME_GROUP, "route")).rejects.toMatchObject({ status: 403 });
  expect(await getSession()).toMatchObject({ email: address });
  await logout(new Request(origin + "/api/auth/logout", { method: "POST", headers: { origin } }));
  await expect(requireMember(HOME_GROUP, "route")).rejects.toMatchObject({ status: 401 });
});

test("local login refuses other addresses and origins", async () => {
  expect((await login(request("unlisted@example.test"))).status).toBe(403);
  expect((await login(request(address, "https://outside.test"))).status).toBe(403);
  expect(await getSession()).toBeNull();
});

test("declining an unconfirmed history frees the address and preserves the author", async () => {
  const state = await updateState(s => ({ ...s,
    people: s.people.map((p,i) => i ? p : { ...p, email: address }),
  }));
  await login(request(address));
  await confirm(new Request(origin + "/api/me/confirm", { method: "POST", headers: { origin },
    body: new URLSearchParams({ id: state.people[0].id, reject: "1" }) }));
  const after = await readState();
  expect(after.people[0]).toMatchObject({ id: state.people[0].id, joined: false, email: null });
  expect(after.groups).toEqual(state.groups);
  expect(await getSession()).toBeNull();
});

test("correcting and then restoring an address still requires a fresh sign-in", async () => {
  const state = await updateState(s => ({ ...s,
    people: s.people.map((p,i) => i ? p : { ...p, name: "Ana", joined: true, email: address }),
  }));
  const id = state.people[0].id;
  await login(request(address));
  expect(await getSession()).toMatchObject({ email: address });
  await updateState(s => assignEmail(s, id, "sample-1@example.test"));
  expect(await getSession()).toBeNull();
  await updateState(s => assignEmail(s, id, address));
  expect(await getSession()).toBeNull();
  await login(request(address));
  expect(await getSession()).toMatchObject({ email: address });
});
