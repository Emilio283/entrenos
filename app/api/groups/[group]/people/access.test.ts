import { requireAdmin, requireMember } from "@/lib/access";
import { postsIn } from "@/lib/domain/posts";
import { audienceOf, membersOf, historyOf } from "@/lib/domain/visibility";
import { ranking } from "@/lib/domain/workouts";
import { assignEmail } from "@/lib/domain/people";
import { departure, restore } from "../workouts/undo";
import { invitationDetails, undoGroup, enterGroup, deleteGroup, changeRole } from "@/app/g/[group]/admin/actions";
import { respond, withdraw } from "@/lib/domain/invitations";
import { inbox } from "@/lib/domain/responses";
import { checkMembership } from "@/lib/access";
import { addPeople, soleGroup } from "@/lib/domain/groups";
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

function login(email: string | null) {
  vi.mocked(getSession).mockImplementation(async () => email ? { email, state: await readState() } : null);
}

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
  login(email);
  vi.mocked(readState).mockImplementation(async () => state);
  vi.mocked(updateState).mockImplementation(async change => state = change(state));
});
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

test.each(["b@example.test", "x@example.test", null])("rejects unauthorized writes by %s", async address => {
  login(address);
  for (const response of await Promise.all([
    rename(request(), context), POST(request(), context),
    PATCH(request(), context), DELETE(request(), context),
  ])) expect(response.status).toBe(address ? 403 : 401);
  expect((await create(request())).status).toBe(address ? 400 : 401);
  if (address !== "b@example.test") {
    expect((await GET()).status).toBe(address ? 403 : 401);
    expect((await preferences(request({ name: "X" }))).status).toBe(address ? 400 : 401);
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
  state = respond(state, state.groups.find(group => group.id === id)!.invitations![0].id, "b@example.test", "accept");
  expect(state.groups.find(group => group.id === id)!.people[1].name).toBe("Bee");
  expect(state.groups.find(group => group.id === "g")!.people[1].name).toBe("b");
  expect((await DELETE(request(), { params })).ok).toBe(true);
  expect(membersOf(state, id)).toHaveLength(1);
  expect((await preferences(request({ theme: "dark", language: "es" }))).ok).toBe(true);
  expect(state.people[0]).toMatchObject({ theme: "dark", language: "es" });
});

test("an unclaimed home allows its creator to invite others and then claim their own seat", async () => {
  const creator = "creator@example.test";
  vi.stubEnv("GROUP_CREATORS", creator);
  login(creator);
  const home = state.groups[0];
  home.id = "entrenos";
  home.admins = [];
  const params = Promise.resolve({ group: home.id });
  expect((await POST(request({ emails: "guest@example.test" }), { params })).status).toBe(200);
  expect(state.groups[0].invitations?.[0].email).toBe("guest@example.test");
  expect(membersOf(state, home.id)).toHaveLength(2);
  expect((await POST(request({ emails: creator }), { params })).status).toBe(200);
  const owner = state.people.find(p => p.email === creator)!;
  expect(state.groups[0].admins).toEqual([owner.id]);
  expect(membersOf(state, home.id).some(p => p.id === owner.id)).toBe(true);
});

test("bootstrap creators can assign legacy accounts without membership", async () => {
  vi.stubEnv("GROUP_CREATORS", "owner@example.test");
  login("owner@example.test");
  state.groups[0].id = "entrenos";
  state.groups[0].admins = [];
  state.people[0].email = null;
  const params = Promise.resolve({ group: "entrenos", id: "a" });
  expect((await PATCH(request({ name: "Owner", originalEmail: null, email: "Owner@example.test" }), { params })).ok).toBe(true);
  expect(state.people[0].email).toBe("owner@example.test");
  expect(state.groups[0].admins).toEqual(["a"]);
  expect((await DELETE(request(), { params })).status).toBe(409);
});

test("removal and rejoining preserve history, totals and one-time photos", async () => {
  const params = Promise.resolve({ group: "g", id: "b" });
  state.workouts.push({
    id: "w", people: ["b"], createdBy: "b", type: "gym", date: "2026-01-01",
    createdAt: "2026-01-01T12:00:00Z", photos: [], notes: [], shares: [{ group: "g", by: "b" }],
  });
  const photo = { id: "p", by: "b", once: true, seenBy: ["a"] };
  state.workouts[0].photos.push(photo);
  const before = postsIn(state, "g", "a");
  expect((await DELETE(request(), { params })).ok).toBe(true);
  expect(membersOf(state, "g").map(p => p.id)).toEqual(["a"]);
  expect(postsIn(state, "g", "a")).toEqual(before);
  expect(audienceOf(state, state.workouts[0], photo)).toEqual(["a"]);
  expect(ranking(historyOf(state, "g"), before)[1]).toMatchObject({ count: 1, person: { id: "b", left: true } });
  login("b@example.test");
  await expect(requireMember("g", "route")).rejects.toMatchObject({ status: 403 });
  login(email);
  expect((await POST(request({ emails: "B@example.test" }), context)).ok).toBe(true);
  expect(state.groups[0].people[1].left).toBe(true);
  const key = state.groups[0].invitations![0].id;
  expect(inbox(state, "b@example.test", "b").invitations[0].count).toBe(1);
  expect(respond(state, key, "b@example.test", "decline").workouts).toEqual(state.workouts);
  expect(withdraw(state, key, email).workouts).toEqual(state.workouts);
  state = respond(state, key, "b@example.test", "accept");
  expect(postsIn(state, "g", "a")).toEqual(before);
  expect(ranking(membersOf(state, "g"), before)[0].count).toBe(1);
});

test("group menu only includes memberships, faces and per-group permissions", async () => {
  const group = state.groups[0];
  state.groups.push({ ...group, id: "other", admins: ["b"] },
    { ...group, id: "hidden", people: [group.people[1]] });
  const menu = await (await GET()).json();
  expect(menu.creation).toBe("open");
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
  expect(state.groups[0].admins).toEqual(["a"]);
  expect(state.groups[0].types).toEqual(standardTypes);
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

test("only joined members can become admins", async () => {
  state.people[1].joined = false;
  expect(await changeRole("g", "b", "promote")).toBe("not_joined");
  state.people[1].joined = true;
  expect(await changeRole("g", "b", "promote")).toMatchObject({ undo: expect.any(String) });
  expect(state.groups[0].admins).toEqual(["a", "b"]);
  expect(await changeRole("g", "b", "remove")).toMatchObject({ undo: expect.any(String) });
  expect(state.groups[0].admins).toEqual(["a"]);
  expect(membersOf(state, "g").map(p => p.id)).toEqual(["a"]);
});

test.each(["demote", "leave", "remove"] as const)("last admin must hand over to %s", async action => {
  expect(await changeRole("g", "a", action)).toBe("last_admin");
  expect(await changeRole("g", "a", action, "a")).toBe("last_admin");
  state.people[1].joined = false;
  expect(await changeRole("g", "a", action, "b")).toBe("not_joined");
  state.people[1].joined = true;
  expect(await changeRole("g", "a", action, "b")).toMatchObject({ undo: expect.any(String) });
  expect(state.groups[0].admins).toEqual(["b"]);
  expect(membersOf(state, "g").some(p => p.id === "a")).toBe(action === "demote");
});

test("concurrent admins stepping down cannot leave the group without an admin", async () => {
  state.groups[0].admins.push("b");
  vi.mocked(getSession).mockResolvedValueOnce({ email, state }).mockResolvedValueOnce({ email: "b@example.test", state });
  const results = await Promise.all([changeRole("g", "a", "demote"), changeRole("g", "b", "demote")]);
  expect(results).toContain("last_admin");
  expect(results).toContainEqual({ undo: expect.any(String) });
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

test("members can leave but cannot change roles", async () => {
  login("b@example.test");
  expect(await changeRole("g", "b", "promote")).toBe("forbidden");
  expect(await changeRole("g", "a", "leave")).toBe("forbidden");
  expect(await changeRole("g", "b", "leave", "a")).toBe("forbidden");
  expect(await changeRole("g", "b", "leave")).toMatchObject({ undo: expect.any(String) });
  login(email);
  expect(await changeRole("g", "a", "remove", "b")).toBe("not_joined");
});

test("claiming cannot merge an existing admin into a legacy profile", async () => {
  vi.stubEnv("GROUP_CREATORS", email);
  state.groups.push({ ...state.groups[0], id: "entrenos", admins: [], people: [{ id: "b", name: "Bee" }] });
  state.people[1].email = null;
  const params = Promise.resolve({ group: "entrenos", id: "b" });
  expect((await PATCH(request({ name: "Bee", originalEmail: null, email }), { params })).ok).toBe(false);
  expect(state.groups.map(group => group.admins)).toEqual([["a"], []]);
});

test("only admins can preview returns and the first new invitation opens its link once", async () => {
  state.groups[0].people.pop();
  state.people[1].name = "Bea";
  const emails = "b@example.test c@example.test d@example.test";
  expect(await invitationDetails("g", emails)).toEqual({ returning: [] });
  const result = await (await POST(request({ emails }), context)).json();
  expect(result.share).toBe(state.groups[0].invitations![0].id);
  expect((await (await POST(request({ emails }), context)).json()).share).toBeUndefined();
  login("b@example.test");
  await expect(invitationDetails("g", emails)).rejects.toMatchObject({ status: 403 });
});

test("creation and pasted invitations are atomic and case insensitive", async () => {
  vi.stubEnv("GROUP_CREATORS", email);
  expect((await create(request({ name: "Two", emails: "sample-new@gmail.com; bad" }))).status).toBe(400);
  expect(state.groups).toHaveLength(1);
  const emails = "Sample-Bee@gmail.com, b@example.test;\n SAMPLE-BEE@gmail.com";
  expect((await create(request({ name: "Two", emails }))).ok).toBe(true);
  expect(state.groups[0].invitations?.map(p => p.name)).toEqual([ "sample-bee", "b"]);
  expect((await POST(request({ emails: "sample-extra@gmail.com b@example.test" }), context)).status).toBe(400);
  expect(state.people).toHaveLength(3);
  expect((await POST(request({ emails: "sample-extra@gmail.com sample-another@gmail.com" }), context)).ok).toBe(true);
  expect(state.groups.find(group => group.id === "g")!.people).toHaveLength(2);
  expect(state.groups.find(group => group.id === "g")!.invitations).toHaveLength(2);
  expect((await rename(request({ name: "TWO", originalName: "Group" }), context)).status).toBe(400);
});

test("deleting needs the current name and admin rights and only marks the group", async () => {
  login("b@example.test");
  expect(await deleteGroup("g", "Group")).toBe("forbidden");
  login(email);
  expect(await deleteGroup("g", "wrong")).toBe("conflict");
  expect(await deleteGroup("g", "Group")).toMatchObject({ undo: expect.any(String) });
  expect(state.groups[0].deleted).toBe(true);
  expect(state.groups[0].people).toHaveLength(2);
  await expect(requireMember("g", "route")).rejects.toMatchObject({ status: 403 });
  expect((await GET()).status).toBe(403);
  expect((await rename(request({ name: "New" }), context)).status).toBe(403);
  expect(await changeRole("g", "b", "promote")).toBe("forbidden");
});

test("a group link alone never authorizes people or posts", async () => {
  login("guest@example.test");
  await expect(requireMember("g", "route")).rejects.toMatchObject({ status: 403 });
  expect(await (await GET()).json()).toEqual({ error: "forbidden" });
});

test("leaving and rejoining restores the local name, count and gallery without the admin role", async () => {
  state.groups[0].people[1].name = "Bee";
  state.groups[0].admins.push("b");
  state.workouts.push({
    id: "old", people: ["b"], createdBy: "b", type: "gym", date: "2026-01-01",
    createdAt: "", photos: [{ id: "pic", by: "b", once: false, seenBy: [] }], notes: [],
    shares: [{ group: "g", by: "b" }],
  });
  const posts = postsIn(state, "g", "a");
  login("b@example.test");
  expect(await changeRole("g", "b", "leave")).toMatchObject({ undo: expect.any(String) });
  expect(postsIn(state, "g", "a")).toEqual(posts);
  expect(ranking(historyOf(state, "g"), posts).at(-1)?.count).toBe(1);
  expect((await POST(request({ emails: "sample-other@gmail.com" }), context)).status).toBe(403);
  login(email);
  expect((await POST(request({ emails: "b@example.test" }), context)).ok).toBe(true);
  state = respond(state, state.groups[0].invitations![0].id, "b@example.test", "accept");
  expect(membersOf(state, "g")[1].name).toBe("Bee");
  expect(state.groups[0].admins).toEqual(["a"]);
  expect(postsIn(state, "g", "a")).toEqual(posts);
  expect(await deleteGroup("g", "Group")).toMatchObject({ undo: expect.any(String) });
  expect(postsIn(state, "g", "a")).toEqual([]);
  expect(state.workouts[0].photos[0].id).toBe("pic");
});

test("pasted mail accepts Gmail addresses and local test accounts", async () => {
  expect((await POST(request({ emails: "user@other.invalid" }), context)).status).toBe(400);
});

test("a login elsewhere does not qualify an invitee for handover until entry here", async () => {
  vi.stubEnv("GROUP_CREATORS", email);
  const { id } = await (await create(request({ name: "New", emails: "b@example.test" }))).json();
  expect(await changeRole(id, "a", "leave", "b")).toBe("not_joined");
  expect(await changeRole(id, "b", "promote")).toBe("forbidden");
  login("b@example.test");
  state = respond(state, state.groups.find(group => group.id === id)!.invitations![0].id, "b@example.test", "accept");
  login(email);
  expect(await changeRole(id, "a", "leave", "b")).toMatchObject({ undo: expect.any(String) });
});

test("a retry cannot rename over a concurrent rename", async () => {
  vi.mocked(updateState).mockImplementationOnce(async change => {
    change(state);
    state.groups[0].name = "Other";
    return change(state);
  });
  expect((await rename(request({ name: "New", originalName: "Group" }), context)).status).toBe(409);
  expect(state.groups[0].name).toBe("Other");
});

test("correcting an unused invitation replaces the mistyped name even in history", async () => {
  await POST(request({ emails: "mistyped@example.test" }), context);
  const id = state.groups[0].invitations![0].id;
  state = withdraw(state, id, email, "correct@example.test");
  expect(() => respond(state, id, "mistyped@example.test", "accept")).toThrow();
  expect(state.groups[0].invitations![0].name).toBe("correct");
  expect(JSON.stringify(historyOf(state, "g"))).not.toContain("mistyped");
});

test("a refused identity merge preserves a pending solo workout undo", () => {
  state.people[1].email = null;
  const entry = departure(state, {
    id: "w", createdAt: "now", date: "2026-01-01", type: "gym", createdBy: "a", people: ["a"],
    photos: [{ id: "p", by: "a", once: true, seenBy: ["a", "b"] }],
    notes: [{ by: "a", text: "Hi" }], shares: [{ by: "a", group: "g" }],
  }, "g", "a");
  const pending = { ...state, departures: [entry] };
  expect(() => assignEmail(pending, "b", email)).toThrow("Email belongs to someone else");
  expect(restore(pending, "g", "a", "w").workouts[0]).toMatchObject({
    createdBy: "a", people: ["a"], photos: [{ by: "a", seenBy: ["a", "b"] }],
    notes: [{ by: "a" }], shares: [{ by: "a" }],
  });
});

test("only the departing admin can undo a handover, once", async () => {
  const result = await changeRole("g", "a", "leave", "b");
  if (typeof result === "string") throw new Error(result);
  login("b@example.test");
  expect(await undoGroup(result.undo)).toBeNull();
  login(email);
  expect(await undoGroup(result.undo)).toBe("g");
  expect(state.groups[0].admins).toEqual(["a"]);
  expect(membersOf(state, "g")).toHaveLength(2);
  expect(await undoGroup(result.undo)).toBeNull();
});

test("rejects an expired group undo", async () => {
  const result = await deleteGroup("g", "Group");
  if (typeof result === "string") throw new Error(result);
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 30_001);
  try {
    expect(await undoGroup(result.undo)).toBeNull();
    expect(state.groups[0].deleted).toBe(true);
  } finally {
    vi.restoreAllMocks();
  }
});

async function removed(id: string) {
  const result = await changeRole("g", id, "remove");
  if (typeof result === "string") throw new Error(result);
  return result.undo;
}

test.each([["b", "c"], ["c", "b"]])("undoes two removals one by one, %s first", async (first, second) => {
  const [a, b] = state.groups[0].people;
  state.groups[0].people.push({ id: "c", name: "c" });
  state.people.push({ ...state.people[1], id: "c", email: "c@example.test" });
  const before = structuredClone(state.groups);
  const undo = { b: await removed("b"), c: await removed("c") } as Record<string, string>;
  expect(await undoGroup(undo[first])).toBe("g");
  expect(membersOf(state, "g").map(person => person.id).sort()).toEqual([a.id, first].sort());
  expect(await undoGroup(undo[second])).toBe("g");
  expect(state.groups).toEqual(before);
  expect(b.id).toBe("b");
});

test("an undo keeps later changes and refuses when the same thing changed again", async () => {
  const undo = await removed("b");
  state = { ...state, groups: [{ ...state.groups[0], name: "Other" }] };
  expect(await undoGroup(undo)).toBe("g");
  expect(state.groups[0].name).toBe("Other");
  expect(membersOf(state, "g")).toHaveLength(2);
  const again = await removed("b");
  const [group] = state.groups;
  state = { ...state, groups: [{ ...group, people: [...group.people.filter(person => person.id !== "b"), { id: "b", name: "Bea" }] }] };
  const after = structuredClone(state.groups);
  expect(await undoGroup(again)).toBeNull();
  expect(state.groups).toEqual(after);
});

test("invitation and rename receipts reverse only their own change", async () => {
  const added = await (await POST(request({ emails: "new@example.test" }), context)).json();
  expect(await undoGroup(added.undo)).toBe("g");
  expect(membersOf(state, "g")).toHaveLength(2);
  const changed = await (await rename(request({ name: "New", originalName: "Group" }), context)).json();
  expect(await undoGroup(changed.undo)).toBe("g");
  expect(state.groups[0].name).toBe("Group");
});

test("names are limited to 40 characters on both add and edit", async () => {
  const name = "a".repeat(41);
  expect((await POST(request({ name, email: "x@example.test" }), context)).status).toBe(400);
  expect((await PATCH(request({ name, email, originalEmail: email }), context)).status).toBe(400);
  expect((await POST(request({ name: name.slice(1), email: "x@example.test" }), context)).ok).toBe(true);
});

test("an empty DELETE stream needs no JSON body, malformed JSON still fails", async () => {
  const params = Promise.resolve({ group: "g", id: "b" });
  const remove = (body: string) => DELETE(new Request("https://example.test", { method: "DELETE", body }), { params });
  expect((await remove("{")).status).toBe(400);
  expect((await remove("")).ok).toBe(true);
  expect(membersOf(state, "g").map(p => p.id)).toEqual(["a"]);
});

test("correcting a pending address retains actual participation", async () => {
  state.people[1].joined = false;
  const other = { ...state.groups[0], id: "other", people: [state.groups[0].people[0]] };
  state.groups.push(other);
  state = addPeople(state, other, email, "b@example.test", "unused");
  const old = state.groups[1].invitations![0].id;
  state.workouts.push({ id: "w", createdAt: "2026-01-01T12:00:00Z", date: "2026-01-01", type: "gym", createdBy: "a",
    people: ["a", "b"], notes: [], photos: [], shares: [{ group: "g", by: "a" }] });
  const params = Promise.resolve({ group: "g", id: "b" });
  const fields = { name: "b", originalEmail: "b@example.test", email: "correct@example.test" };
  const result = await PATCH(request(fields), { params });
  expect(result.ok).toBe(true);
  expect(historyOf(state, "g").find(p => p.id === "b")?.left).toBeFalsy();
  expect(postsIn(state, "g", "a")[0].people).toContain("b");
  expect(state.people[1].email).toBe(fields.email);
  expect(state.groups[1].invitations).toEqual([]);
  expect((await preferences(request({ undo: state.people[1].correction!.id }))).ok).toBe(true);
  expect(state.people[1].email).toBe(fields.originalEmail);
  expect(state.groups[1].invitations).toMatchObject([{ person: "b", email: fields.originalEmail }]);
  expect(state.groups[1].invitations![0].id).not.toBe(old);
  expect(membersOf(state, "g").map(p => p.id)).toEqual(["a", "b"]);
});

test("a retry cannot hand over to someone removed and invited again", async () => {
  vi.mocked(updateState).mockImplementationOnce(async change => {
    change(state);
    Object.assign(state.groups[0].people[1], { pending: true });
    return change(state);
  });
  expect(await changeRole("g", "a", "leave", "b")).toBe("not_joined");
  expect(state.groups[0].admins).toEqual(["a"]);
});

test("undoing the first edit never gives up the bootstrap claim", async () => {
  vi.stubEnv("GROUP_CREATORS", email);
  state.groups[0].id = "entrenos";
  state.groups[0].admins = [];
  const params = Promise.resolve({ group: "entrenos" });
  const result = await rename(request({ name: "New", originalName: "Group" }), { params });
  expect(await undoGroup((await result.json()).undo)).toBe("entrenos");
  expect(state.groups[0].admins).toEqual(["a"]);
});

test("entering without membership or a session is a clean refusal", async () => {
  const before = structuredClone(state);
  login("other@example.test");
  expect(await enterGroup("g")).toBe("forbidden");
  vi.mocked(getSession).mockResolvedValue(null);
  expect(await enterGroup("g")).toBe("signed_out");
  expect(state).toEqual(before);
});

test.each(["leave", "remove"] as const)("history records when a member departs via %s", async action => {
  const now = new Date("2027-01-01T12:34:56.000Z");
  vi.useFakeTimers().setSystemTime(now);
  try {
    if (action === "leave") login("b@example.test");
    const result = await changeRole("g", "b", action);
    if (typeof result === "string") throw new Error(result);
    expect(historyOf(state, "g").find(p => p.id === "b")).toMatchObject({ left: true, leftAt: now.toISOString() });
    expect(await undoGroup(result.undo)).toBe("g");
    expect(historyOf(state, "g").find(p => p.id === "b")).not.toHaveProperty("leftAt");
  } finally {
    vi.useRealTimers();
  }
});

test("bootstrap access agrees for the menu, page and writes only on the unclaimed home group", async () => {
  vi.stubEnv("GROUP_CREATORS", email);
  state.groups[0].admins = [];
  state.groups.push({ ...state.groups[0], id: "entrenos", name: "Home" });
  const menu = await (await GET()).json();
  expect(menu.groups.map((g: { admin: boolean }) => g.admin)).toEqual([false, true]);
  await expect(requireAdmin("g", "route")).rejects.toMatchObject({ status: 403 });
  expect((await requireAdmin("entrenos", "route")).email).toBe(email);
  expect(await changeRole("g", "b", "promote")).toBe("forbidden");
  expect(await changeRole("entrenos", "b", "promote")).toHaveProperty("undo");
});

test("pending is outside every membership gate and the bell reveals only the invitation", async () => {
  state.people[1].joined = false;
  expect(membersOf(state, "g")).toHaveLength(2);
  const guest = "guest@example.test";
  await POST(request({ emails: guest }), context);
  const { id, person } = state.groups[0].invitations![0];
  login(guest);
  await expect(requireMember("g", "route")).rejects.toMatchObject({ status: 403 });
  expect(() => checkMembership(state, "g", guest, person)).toThrow();
  expect((await GET()).status).toBe(403);
  expect((await POST(request({ emails: email }), context)).status).toBe(403);
  expect((await preferences(request({ group: "g", muted: true }))).status).toBe(403);
  state = respond(state, id, guest, "defer");
  expect(inbox(state, guest, person)).toMatchObject({ groups: [], rows: [], corrections: [],
    invitations: [{ id, group: "Group", by: "a", count: 0, deferred: true }] });
  state.groups[0].admins = [];
  state.groups[0].id = "entrenos";
  vi.stubEnv("GROUP_CREATORS", guest);
  await expect(requireAdmin("entrenos", "route")).rejects.toMatchObject({ status: 403 });
});

test("withdraw and accept recheck the winning write on retry", async () => {
  const guest = "guest@example.test";
  await POST(request({ emails: guest }), context);
  const { id, person } = state.groups[0].invitations![0];
  state.people.find(p => p.id === person)!.joined = true;
  const accept = (s: State) => respond(s, id, guest, "accept");
  expect(() => respond(state, id, email, "accept")).toThrow();
  const changed = assignEmail(state, person, "changed@example.test");
  expect(() => accept(assignEmail(changed, person, guest))).toThrow();
  const accepted = accept(state);
  expect(accept(accepted)).toEqual(accepted);
  expect(inbox(accepted, email, "a").entries).toHaveLength(1);
  expect(() => withdraw(accepted, id, email)).toThrow();
  const handedOver = accept({ ...state, groups: [{ ...state.groups[0], admins: ["b"] }] });
  expect(inbox(handedOver, "b@example.test", "b").entries).toHaveLength(1);
  expect(handedOver.groups[0].entries![0].inviter).toBe("a");
  expect(inbox(handedOver, email, "a").entries).toHaveLength(0);
  const removed = withdraw(state, id, email);
  expect(() => accept(removed)).toThrow();
  expect(membersOf(removed, "g").some(m => m.id === person)).toBe(false);
});

test.each(["member", "former with workouts", "former without workouts", "expired"])(
  "email correction checks a deleted group's undo window for a %s", async scenario => {
    const other = structuredClone(state.groups[0]);
    other.id = "other";
    if (scenario.startsWith("former")) other.people[1].left = true;
    state.groups.push(other);
    if (scenario === "former with workouts") state.workouts.push({
      id: "past", type: "gym", createdAt: "2026-01-01", date: "2026-01-01", createdBy: "b",
      people: ["b"], notes: [], photos: [{ id: "pic", by: "b", once: false, seenBy: [] }],
      shares: [{ group: other.id, by: "b" }],
    });
    const before = structuredClone(state);
    const deleted = await deleteGroup(other.id, other.name);
    if (typeof deleted === "string") throw new Error(deleted);
    if (scenario === "expired") vi.spyOn(Date, "now").mockReturnValue(Date.now() + 30_001);
    try {
      const fields = { name: "b", originalEmail: "b@example.test", email: "new@example.test" };
      const result = await PATCH(request(fields), { params: Promise.resolve({ group: "g", id: "b" }) });
      if (scenario === "former without workouts" || scenario === "expired") {
        expect(result.status).toBe(200);
        expect(state.people[1].email).toBe(fields.email);
      } else {
        expect(result.status).toBe(403);
        expect(await result.json()).toEqual({ error: "anotherGroup" });
        expect(await undoGroup(deleted.undo)).toBe(other.id);
        expect(state.people).toEqual(before.people);
        expect(state.groups).toEqual(before.groups);
        expect(state.workouts).toEqual(before.workouts);
      }
    } finally {
      vi.restoreAllMocks();
    }
  });

test.each(["member", "left", "deleted member", "deleted former", "admin", "left without workouts"])(
  "both the admin and the person must still qualify to undo an email correction (%s)", async scenario => {
    const fields = { name: "b", originalEmail: "spare@example.test", email: "friend@example.test" };
    state.people[1].email = fields.originalEmail;
    const result = await PATCH(request(fields), { params: Promise.resolve({ group: "g", id: "b" }) });
    expect(result.status).toBe(200);
    const undo = state.people[1].correction!.id;
    if (scenario === "admin") {
      state.groups[0].admins.push("b");
    } else {
      const other = structuredClone(state.groups[0]);
      other.id = "other";
      state.groups.push(other);
      if (scenario === "left" || scenario === "deleted former") state.workouts.push({
        id: "past", type: "gym", createdAt: "2026-01-01", date: "2026-01-01", createdBy: "b",
        people: ["b"], notes: [{ by: "b", text: "private" }], photos: [{ id: "pic", by: "b", once: false, seenBy: [] }],
        shares: [{ group: other.id, by: "b" }],
      });
      if (scenario.startsWith("left") || scenario === "deleted former") {
        login(fields.email);
        expect(await changeRole(other.id, "b", "leave")).toHaveProperty("undo");
        login(email);
      }
      if (scenario.startsWith("deleted")) expect(await deleteGroup(other.id, other.name)).toHaveProperty("undo");
    }
    const before = structuredClone(state);
    for (const actor of [email, fields.email]) {
      login(actor);
      state = structuredClone(before);
      const response = await preferences(request({ undo }));
      if (scenario === "left without workouts") {
        expect(response.status).toBe(200);
        expect(state.people[1].email).toBe(fields.originalEmail);
      } else {
        expect(response.status).toBe(403);
        expect(await response.json()).toEqual({ error: scenario === "admin" ? "isAdmin" : "anotherGroup" });
        expect(state).toEqual(before);
      }
    }
  });

test("only the admin who renamed a group can retry the saved rename", async () => {
  state.groups[0].admins.push("b");
  const save = () => rename(request({ originalName: "Group", name: "New" }), context);
  const { undo } = await (await save()).json();
  const saved = structuredClone(state);
  const retry = await save();
  expect(retry.status).toBe(200);
  expect(await retry.json()).not.toHaveProperty("undo");
  login("b@example.test");
  expect((await save()).status).toBe(409);
  expect(state).toEqual(saved);
  login(email);
  expect(await undoGroup(undo)).toBe("g");
  expect(state.groups[0].name).toBe("Group");
  expect(state.groups[0].nameSave).toBeUndefined();
});

test("the original admin can rename again after another admin restores the old name", async () => {
  state.groups[0].admins.push("b");
  const save = () => rename(request({ originalName: "Group", name: "New" }), context);
  expect((await save()).status).toBe(200);
  login("b@example.test");
  expect((await rename(request({ originalName: "New", name: "Group" }), context)).status).toBe(200);
  login(email);
  expect(await (await save()).json()).toHaveProperty("undo");
  expect(state.groups[0].name).toBe("New");
});
