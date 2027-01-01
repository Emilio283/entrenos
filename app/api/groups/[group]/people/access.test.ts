import { soleGroup } from "@/lib/domain/groups";
import { standardTypes } from "@/lib/domain/group-types";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { getSession } from "@/lib/session";
import { readState, updateState } from "@/lib/state";
import type { State } from "@/lib/domain/types";
import { POST as create, GET } from "../../route";
import { PATCH as rename } from "../route";
import { POST } from "./route";
import { PATCH, DELETE } from "./[id]/route";
import { PATCH as preferences } from "@/app/api/me/preferences/route";

vi.mock("@/lib/session", () => ({ getSession: vi.fn() }));
vi.mock("@/lib/state", () => ({ HOME_GROUP: "entrenos", readState: vi.fn(), updateState: vi.fn() }));

const email = "a@example.test";
const context = { params: Promise.resolve({ group: "g", id: "a" }) };
const request = (body = {}) => new Request("https://example.test", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});
let state: State;
beforeEach(() => {
  vi.stubEnv("GROUP_CREATORS", "");
  const people = ["a", "b"].map(id => ({ id, name: id }));
  state = {
    people: people.map(({ id }) => ({
      id, email: id + "@example.test", photo: null, joined: true, messages: {}, theme: null, language: null,
    })),
    groups: [{ id: "g", name: "Group", adminEmail: email, people, types: standardTypes }],
    workouts: [],
  };
  vi.mocked(getSession).mockResolvedValue({ email });
  vi.mocked(readState).mockImplementation(async () => state);
  vi.mocked(updateState).mockImplementation(async change => state = change(state));
});
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

test.each(["b@example.test", "x@example.test", null])("rejects unauthorized writes by %s", async address => {
  vi.mocked(getSession).mockResolvedValue(address ? { email: address } : null);
  for (const response of await Promise.all([
    create(request()), rename(request(), context), POST(request(), context),
    PATCH(request(), context), DELETE(request(), context),
  ])) expect(response.status).toBe(address ? 403 : 401);
  if (address !== "b@example.test") {
    expect((await GET()).status).toBe(address ? 403 : 401);
    expect((await preferences(request())).status).toBe(address ? 403 : 401);
  }
});

test("guards admin and validates addresses", async () => {
  expect((await DELETE(request(), context)).status).toBe(403);
  for (const address of ["B@example.test", "x@@a.test", "x@a..test"]) {
    expect((await POST(request({ name: "X", email: address }), context)).status).toBe(400);
  }
  expect(state.people).toHaveLength(2);
});

test("rechecks admin on retry", async () => {
  vi.mocked(readState).mockResolvedValueOnce(state);
  state = { ...state, groups: [{ ...state.groups[0], adminEmail: "b@example.test" }] };
  expect((await rename(request({ name: "New" }), context)).status).toBe(403);
});

test("creates, reuses identities, keeps names local and saves preferences", async () => {
  vi.stubEnv("GROUP_CREATORS", email.toUpperCase());
  const { id } = await (await create(request({ name: "Two" }))).json();
  const params = Promise.resolve({ group: id, id: "b" });
  expect((await POST(request({ name: "Bee", email: "B@example.test" }), { params })).ok).toBe(true);
  expect(state.people).toHaveLength(2);
  expect(state.groups[1].people[1].name).toBe("Bee");
  expect(state.groups[0].people[1].name).toBe("b");
  expect((await DELETE(request(), { params })).ok).toBe(true);
  expect(state.groups[1].people).toHaveLength(1);
  expect((await preferences(request({ theme: "dark", language: "es" }))).ok).toBe(true);
  expect(state.people[0]).toMatchObject({ theme: "dark", language: "es" });
});

test("bootstrap creators can assign legacy accounts without membership", async () => {
  vi.stubEnv("GROUP_CREATORS", "owner@example.test");
  vi.mocked(getSession).mockResolvedValue({ email: "owner@example.test" });
  state.groups[0].id = "entrenos";
  state.groups[0].adminEmail = null;
  state.people[0].email = null;
  const params = Promise.resolve({ group: "entrenos", id: "a" });
  expect((await PATCH(request({ name: "Owner", originalEmail: null, email: "Owner@example.test" }), { params })).ok).toBe(true);
  expect(state.people[0].email).toBe("owner@example.test");
  expect((await DELETE(request(), { params })).status).toBe(403);
});

test("removal preserves history and revokes preferences for the last group", async () => {
  const params = Promise.resolve({ group: "g", id: "b" });
  state.workouts.push({
    id: "w", people: ["b"], createdBy: "b", type: "gym", date: "2026-01-01",
    createdAt: "2026-01-01T12:00:00Z", photos: [], notes: [], shares: [{ group: "g", by: "b" }],
  });
  await DELETE(request(), { params });
  expect(state.workouts[0].people).toEqual(["b"]);
  vi.mocked(getSession).mockResolvedValue({ email: "b@example.test" });
  expect((await preferences(request({ language: "es" }))).status).toBe(403);
});

test("group menu only includes memberships, faces and per-group permissions", async () => {
  const group = state.groups[0];
  state.groups.push({ ...group, id: "other", adminEmail: "b@example.test" },
    { ...group, id: "hidden", people: [group.people[1]] });
  const menu = await (await GET()).json();
  expect(menu.creator).toBe(false);
  expect(menu.groups.map(({ id, admin }: { id: string; admin: boolean }) => [id, admin]))
    .toEqual([["g", true], ["other", false]]);
  expect(menu.groups[0].members).toEqual([
    { id: "a", name: "a", photo: null, joined: true },
    { id: "b", name: "b", photo: null, joined: true },
  ]);
  expect(JSON.stringify(menu)).not.toContain("@example.test");
});

test("new groups start with the standard workout types", async () => {
  vi.stubEnv("GROUP_CREATORS", email);
  await create(request({ name: "Two" }));
  expect(state.groups[1].types).toEqual(standardTypes);
});

test("stale legacy edits cannot replace an assigned account", async () => {
  const params = Promise.resolve({ group: "g", id: "b" });
  state.people[1].email = null;
  const edit = (email: string) => PATCH(request({ name: "Bee", originalEmail: null, email }), { params });
  expect((await edit("first@example.test")).ok).toBe(true);
  expect((await edit("second@example.test")).status).toBe(409);
  expect(state.people[1].email).toBe("first@example.test");
});

test("admin can change only their display name", async () => {
  const fields = { name: "Alex", email, originalEmail: email };
  expect((await PATCH(request(fields), context)).ok).toBe(true);
  expect(state.groups[0].people[0].name).toBe("Alex");
  expect((await PATCH(request({ ...fields, email: "other@example.test" }), context)).status).toBe(403);
  expect((await DELETE(request(), context)).status).toBe(403);
  expect(state.people[0].email).toBe(email);
});

test("an additional bootstrap option keeps the selector visible", () => {
  const group = state.groups[0];
  const home = { ...group, id: "entrenos", adminEmail: null };
  expect(soleGroup([group], home)).toBeUndefined();
  expect(soleGroup([group])).toBe(group);
  expect(soleGroup([home], home)).toBe(home);
});
