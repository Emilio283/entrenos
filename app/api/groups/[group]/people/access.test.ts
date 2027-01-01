import { changeRole } from "@/app/g/[group]/admin/actions";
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
    groups: [{ id: "g", name: "Group", admins: ["a"], people, types: standardTypes }],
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
  expect((await DELETE(request(), context)).status).toBe(409);
  for (const address of ["B@example.test", "x@@a.test", "x@a..test"]) {
    expect((await POST(request({ name: "X", email: address }), context)).status).toBe(400);
  }
  expect(state.people).toHaveLength(2);
});

test("rechecks admin on retry", async () => {
  vi.mocked(readState).mockResolvedValueOnce(state);
  state = { ...state, groups: [{ ...state.groups[0], admins: ["b"] }] };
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
  state.groups[0].admins = [];
  state.people[0].email = null;
  const params = Promise.resolve({ group: "entrenos", id: "a" });
  expect((await PATCH(request({ name: "Owner", originalEmail: null, email: "Owner@example.test" }), { params })).ok).toBe(true);
  expect(state.people[0].email).toBe("owner@example.test");
  expect(state.groups[0].admins).toEqual(["a"]);
  expect((await DELETE(request(), { params })).status).toBe(409);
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
  state.groups.push({ ...group, id: "other", admins: ["b"] },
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
  expect(state.groups[1].admins).toEqual(["a"]);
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
  expect((await DELETE(request(), context)).status).toBe(409);
  expect(state.people[0].email).toBe(email);
});

test("an additional bootstrap option keeps the selector visible", () => {
  const group = state.groups[0];
  const home = { ...group, id: "entrenos", admins: [] };
  expect(soleGroup([group], home)).toBeUndefined();
  expect(soleGroup([group])).toBe(group);
  expect(soleGroup([home], home)).toBe(home);
});

test("only joined members can become admins and admin rights do not allow creation", async () => {
  state.people[1].joined = false;
  expect(await changeRole("g", "b", "promote")).toBe("not_joined");
  state.people[1].joined = true;
  expect(await changeRole("g", "b", "promote")).toBeNull();
  expect(state.groups[0].admins).toEqual(["a", "b"]);
  expect((await create(request({ name: "Three" }))).status).toBe(403);
  expect(await changeRole("g", "b", "remove")).toBeNull();
  expect(state.groups[0].admins).toEqual(["a"]);
  expect(state.groups[0].people.map(p => p.id)).toEqual(["a"]);
});

test.each(["leave", "demote", "remove"] as const)("last admin must hand over to %s", async action => {
  expect(await changeRole("g", "a", action)).toBe("last_admin");
  expect(await changeRole("g", "a", action, "a")).toBe("last_admin");
  state.people[1].joined = false;
  expect(await changeRole("g", "a", action, "b")).toBe("not_joined");
  state.people[1].joined = true;
  expect(await changeRole("g", "a", action, "b")).toBeNull();
  expect(state.groups[0].admins).toEqual(["b"]);
  expect(state.groups[0].people.some(p => p.id === "a")).toBe(action === "demote");
});

test("concurrent admins stepping down cannot leave the group without an admin", async () => {
  state.groups[0].admins.push("b");
  vi.mocked(getSession).mockResolvedValueOnce({ email }).mockResolvedValueOnce({ email: "b@example.test" });
  const results = await Promise.all([changeRole("g", "a", "demote"), changeRole("g", "b", "demote")]);
  expect(results).toContain("last_admin");
  expect(results).toContain(null);
  expect(state.groups[0].admins).toHaveLength(1);
});

test("a concurrent demotion revokes rights on retry", async () => {
  state.groups[0].admins.push("b");
  vi.mocked(updateState).mockImplementationOnce(async change => {
    change(state);
    state.groups[0].admins = ["b"];
    return change(state);
  });
  expect(await changeRole("g", "b", "remove")).toBe("forbidden");
  expect(state.groups[0].people).toHaveLength(2);
});

test("members may leave but cannot change roles or nominate admins", async () => {
  vi.mocked(getSession).mockResolvedValue({ email: "b@example.test" });
  expect(await changeRole("g", "b", "promote")).toBe("forbidden");
  expect(await changeRole("g", "a", "leave")).toBe("forbidden");
  expect(await changeRole("g", "b", "leave", "a")).toBe("forbidden");
  expect(await changeRole("g", "b", "leave")).toBeNull();
});

test("claiming with a legacy profile remaps admin rights in other groups", async () => {
  vi.stubEnv("GROUP_CREATORS", email);
  state.groups.push({ ...state.groups[0], id: "entrenos", admins: [], people: [{ id: "b", name: "Bee" }] });
  state.people[1].email = null;
  const params = Promise.resolve({ group: "entrenos", id: "b" });
  expect((await PATCH(request({ name: "Bee", originalEmail: null, email }), { params })).ok).toBe(true);
  expect(state.groups.map(group => group.admins)).toEqual([["b"], ["b"]]);
});
