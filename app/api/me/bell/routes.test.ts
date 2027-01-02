import { serve } from "@/app/api/photos/serve";
import { canRead } from "@/app/api/people/photos/photos";
import { mutate } from "@/app/api/groups/[group]/workouts/mutate";
import { findInvitation, respond, withdraw } from "@/lib/domain/invitations";
import { GET as checkAnswer, POST as answer } from "../invitations/route";
import { identity, getSession } from "@/lib/session";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { changeRole, deleteGroup, undoGroup } from "@/app/g/[group]/admin/actions";
import { editWorkout, joinWorkout } from "@/lib/domain/workouts";
import { historyOf, membersOf } from "@/lib/domain/visibility";
import { addPeople, changeMember, createGroup, enter, updateRole } from "@/lib/domain/groups";
import { readState, updateState } from "@/lib/state";
import { pruneResponses, syncResponses } from "@/lib/domain/responses";
import type { State } from "@/lib/domain/types";
import { GET, POST } from "./route";
import { GET as groupMenu } from "@/app/api/groups/route";
import * as notes from "@/app/api/groups/[group]/workouts/[id]/comments/route";
import { PUT as share } from "@/app/api/groups/[group]/workouts/[id]/shares/route";
import { PUT } from "@/app/api/groups/[group]/workouts/[id]/reaction/route";

vi.mock("@/lib/session", () => ({ getSession: vi.fn(), identity: vi.fn() }));
vi.mock("@/lib/state", () => ({ HOME_GROUP: "entrenos", readState: vi.fn(), updateState: vi.fn() }));
let state: State;
const login = (id: string) => vi.mocked(getSession).mockImplementation(async () => ({ email: id + "@example.test", state }));
const context = (group = "g") => ({ params: Promise.resolve({ group, id: "p" }) });
const req = (body: object) => new Request("https://example.test", {
  method: "POST", body: JSON.stringify("text" in body ? { id: crypto.randomUUID(), ...body } : body), headers: { "Content-Type": "application/json" }
});
function acceptInvitation(group: string, email: string) {
  const invite = state.groups.find(g => g.id === group)!.invitations!.find(i => i.email === email)!;
  state = respond(state, invite.id, email, "accept");
}

afterEach(() => { vi.useRealTimers(); });

beforeEach(() => {
  const people = ["a", "b", "c"].map(id => ({ id, name: id }));
  state = {
    people: people.map(({ id }) => ({ id, email: id + "@example.test", joined: true, photo: null, language: null, theme: null, messages: {} })),
    groups: ["g", "h"].map(id => ({ id, name: id, admins: [], people, types: [] })),
    workouts: [{
      id: "p", people: ["a"], createdBy: "a", date: "2026-01-01", createdAt: "2026-01-01T00:00:00Z",
      type: "gym", notes: [], photos: [], shares: ["g", "h"].map(group => ({ group, by: "a" }))
    }]
  };
  vi.mocked(readState).mockImplementation(async () => state);
  vi.mocked(updateState).mockImplementation(async change => state = change(state));
  login("b");
});

test("a pending account can only see its invitation and cannot interact with posts", async () => {
  const email = "b@example.test";
  state.groups = [{ ...state.groups[0], admins: ["a"], people: [state.groups[0].people[0]] }];
  state = addPeople(state, state.groups[0], "a@example.test", email, "new");
  const id = state.groups[0].invitations![0].id;
  const at = new Date().toISOString();
  state.workouts[0].people.push("b");
  state.responses = [{ group: "g", workout: "p", reactions: [{ by: "a", kind: "heart", at }],
    comments: [{ by: "a", id: "private", text: "secret", replyTo: null, at }] }];
  for (const handler of [GET, POST]) {
    const result = await (await handler()).json();
    expect(JSON.stringify(result)).not.toMatch(/heart|secret|joinedAt/);
    expect(result.invitations).toEqual([{ id, group: "g", by: "a", count: 0, total: expect.any(Number), deferred: false }]);
    if (handler === GET) expect(result).toEqual({ unread: 0, invitations: result.invitations });
    else expect(result).toMatchObject({ groups: [], rows: [], entries: [], unread: 0 });
  }
  expect(state.groups[0].invitations![0].deferred).toBe(true);
  expect((await (await GET()).json()).invitations[0].deferred).toBe(true);
  state.people[0].photo = "/avatar";
  expect(canRead(state, "b", "/avatar")).toBe(false);
  for (const once of [true, false]) {
    state.workouts[0].photos = [{ id: "photo", by: "a", seenBy: [], once }];
    expect((await serve(once)(req({}), { params: Promise.resolve({ photo: "photo" }) })).status).toBe(403);
  }
  for (const action of ["save", "join", "edit", "remove", "leave", "rejoin"] as const)
    expect((await mutate(req({}), "g", action, "p")).status).toBe(403);
  for (const handler of [notes.GET, notes.POST, notes.DELETE, notes.PATCH, PUT, share])
    expect((await (handler as typeof PUT)(req({}), context())).status).toBe(403);
});

test("a creator without a profile can withdraw from the unclaimed home only", async () => {
  const email = "owner@example.test";
  vi.stubEnv("GROUP_CREATORS", email);
  try {
    state.groups[0].id = "entrenos";
    state = addPeople(state, state.groups[0], email, "guest@example.test", "guest");
    const id = state.groups[0].invitations![0].id;
    vi.mocked(identity).mockResolvedValue({ email, state, version: "", person: undefined });
    const request = req({ id, action: "withdraw" });
    request.headers.set("origin", "https://example.test");
    state.groups[0].id = "other";
    expect((await answer(request.clone())).status).toBe(403);
    state.groups[0].id = "entrenos";
    expect((await answer(request)).status).toBe(200);
    expect(state.groups[0].invitations).toEqual([]);
  } finally {
    vi.unstubAllEnvs();
  }
});

test.each(["correct", "withdraw"])("undo %s restores the original link only for a withdrawal", async action => {
  const email = "a@example.test";
  state.groups[0].admins = ["a"];
  state = addPeople(state, state.groups[0], email, "guest@example.test", "guest");
  const id = state.groups[0].invitations![0].id;
  vi.mocked(identity).mockResolvedValue({ state, email, version: "", person: { ...state.people[0], name: "Ana" } });
  const request = req({ id, action, email: "correct@example.test" });
  request.headers.set("origin", "https://example.test");
  const response = await answer(request);
  const { undo } = await response.json();
  const guest = "guest@example.test";
  expect(findInvitation(state, id, guest)).toBeUndefined();
  expect(await undoGroup(undo)).toBeNull();
  login("a");
  expect(await undoGroup(undo)).toBe("g");
  expect(state.groups[0].invitations).toMatchObject([{ email: guest }]);
  if (action === "correct") {
    expect(findInvitation(state, id, guest)).toBeUndefined();
    return;
  }
  const found = findInvitation(state, id, guest)!;
  expect(found.group.id).toBe("g");
  expect(findInvitation(state, id, email)).toBeUndefined();
  Object.assign(found.person, { name: "Guest", joined: true });
  vi.mocked(identity).mockResolvedValue({ state, email: guest, version: "", person: found.person });
  const accept = req({ id, action: "accept" });
  accept.headers.set("origin", "https://example.test");
  expect(await (await answer(accept)).json()).toEqual({ group: "g" });
  expect(state.groups[0].people.some(m => m.id === found.person.id)).toBe(true);
  expect(await undoGroup(undo)).toBeNull();
});

test.each(["withdraw", "accept"])("losing request cannot overwrite %s on retry", async winner => {
  const admin = "a@example.test";
  const guest = "b@example.test";
  state.groups = [{ ...state.groups[0], admins: ["a"], people: [state.groups[0].people[0]] }];
  state = addPeople(state, state.groups[0], admin, guest, "new");
  const id = state.groups[0].invitations![0].id;
  const actor = state.people[winner === "withdraw" ? 1 : 0];
  vi.mocked(identity).mockResolvedValue({ state, version: "", email: actor.email!, person: { ...actor, name: actor.id } });
  vi.mocked(updateState).mockImplementationOnce(async change => {
    change(state);
    state = winner === "withdraw" ? withdraw(state, id, admin) : respond(state, id, guest, "accept");
    return change(state);
  });
  const request = req({ id, action: winner === "withdraw" ? "accept" : "withdraw" });
  request.headers.set("origin", "https://example.test");
  expect((await answer(request)).status).toBe(403);
  expect(state.groups[0].people.some(m => m.id === "b")).toBe(winner === "accept");
});

test("a confirmed account can open an empty bell after declining its only invitation", async () => {
  state.people[1].name = "Bea";
  state.groups = [{ ...state.groups[0], admins: ["a"], people: [state.groups[0].people[0]] }];
  state = addPeople(state, state.groups[0], "a@example.test", "b@example.test", "unused");
  state = respond(state, state.groups[0].invitations![0].id, "b@example.test", "decline");
  for (const read of [GET, POST]) {
    const response = await read();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject(read === GET ? { unread: 0 } : { invitations: [], groups: [], rows: [], entries: [] });
  }
});

const nothing = { unread: 0, groups: [], rows: [], invitations: [], entries: [], corrections: [], read: "" };

test("an account without a person gets an empty bell and leaves no trace", async () => {
  state.workouts[0].people = ["a", "c"];
  state.people = state.people.filter(p => p.id !== "b");
  const before = structuredClone(state);
  for (const read of [GET, POST]) {
    const response = await read();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(nothing);
  }
  expect(state).toEqual(before);
});

test("removed accounts cannot read or change anything", async () => {
  state.groups = [];
  for (const read of [GET, POST]) expect(await (await read()).json()).toEqual(nothing);
  for (const handler of [notes.GET, notes.POST, notes.DELETE, notes.PATCH, PUT])
    expect((await (handler as typeof PUT)(req({}), context())).status).toBe(403);
});

test("retries, group isolation, text, ownership, undo and cleanup", async () => {
  await Promise.all(["fire", "heart"].map(kind => PUT(req({ kind }), context())));
  const text = "<em>hello</em>";
  const result = await (await notes.POST(req({ text }), context())).json();
  expect(result.reactions).toHaveLength(1);
  expect(result.comments[0].text).toBe(text);
  expect((await (await notes.GET(req({}), context("h"))).json()).comments).toEqual([]);
  expect((await (await POST()).json()).rows).toEqual([]);
  const { id } = result.comments[0];
  login("a");
  expect((await notes.DELETE(req({ id }), context())).status).toBe(403);
  expect((await (await POST()).json()).rows).toHaveLength(2);
  login("b");
  expect((await (await notes.DELETE(req({ id }), context())).json()).count).toBe(0);
  expect(JSON.stringify(state)).not.toContain(text);
  expect((await notes.PATCH(req({ id, text: "changed" }), context())).status).toBe(400);
  expect((await (await notes.PATCH(req({ id, text }), context())).json()).comments[0].text).toBe(text);
  expect(pruneResponses({ ...state, workouts: [] }).responses).toEqual([]);
  state.workouts[0].shares.shift();
  expect(pruneResponses(state).responses).toEqual(state.responses);
});

test("unopened photos hide text even in replies", async () => {
  expect((await notes.POST(req({ text: "x".repeat(281) }), context())).status).toBe(400);
  await notes.POST(req({ text: "hello" }), context());
  login("c");
  await notes.POST(req({ text: "secret", replyTo: "b" }), context());
  login("b");
  expect((await (await POST()).json()).rows[0].kind).toBe("reply");
  state.workouts[0].photos.push({ id: "f", once: true, by: "a", seenBy: [] });
  expect(await (await notes.GET(req({}), context())).json()).toEqual({ count: 2 });
  state.workouts[0].notes.push({ by: "a", text: "hidden caption" });
  expect(await (await GET()).text()).not.toMatch(/secret|hidden caption/);
  expect(await (await POST()).text()).not.toMatch(/secret|hidden caption/);
  expect((await PUT(req({ kind: "clap" }), context())).status).toBe(403);
  state.workouts[0].photos[0].seenBy.push("b");
  expect(await (await GET()).text()).not.toContain("hidden caption");
  expect(await (await POST()).text()).not.toContain("hidden caption");
  expect(await (await notes.GET(req({}), context())).text()).not.toContain("hidden caption");
});

test("tags use the actor and event time, grouped reactions clear on opening", async () => {
  const at = "2026-02-01T00:00:00.000Z";
  state = syncResponses(state, { ...state, workouts: state.workouts.map(w => ({ ...w, people: ["a", "b"] })) }, "a", at);
  expect((await (await POST()).json()).rows[0]).toMatchObject({ kind: "tag", at, by: "a" });
  await PUT(req({ kind: "clap" }), context());
  login("c");
  await PUT(req({ kind: "fire" }), context());
  login("a");
  const list = await (await POST()).json();
  expect(list.rows).toHaveLength(1);
  expect(list.rows[0].more).toBe(1);
  expect(await (await GET()).json()).toEqual({ unread: 0 });
});

test("access is checked again when the write retries", async () => {
  vi.mocked(updateState).mockImplementation(async change => change({ ...state, groups: [] }));
  expect((await notes.POST(req({ text: "test" }), context())).status).toBe(403);
  expect(await (await POST()).json()).toEqual(nothing);
});

test("changing and withdrawing a reaction leaves no notification", async () => {
  for (const kind of ["strong", "laugh", "clap", null]) {
    const data = await (await PUT(req({ kind }), context())).json();
    expect(data.reactions.map((r: { kind: string }) => r.kind)).toEqual(kind ? [kind] : []);
  }
  login("a");
  expect((await (await POST()).json()).rows).toEqual([]);
});

test("bell includes the originating group's custom type and picture for each viewer", async () => {
  const type = { id: "rowing", name: "Remo", photo: "boat", shown: true };
  state.groups[1].types.push(type);
  state.workouts[0].type = type.id;
  await PUT(req({ kind: "fire" }), context("h"));
  login("a");
  const { groups, rows } = await (await POST()).json();
  expect(rows[0].group).toBe("h");
  expect(groups[1].types).toContainEqual({ ...type, own: true });
  expect(groups[0].types).toContainEqual({ ...type, own: false });
});

async function toggle(on: boolean) {
  const request = new Request("https://example.test", {
    method: "PUT", body: JSON.stringify({ target: "h", on }),
  });
  expect((await share(request, context())).ok).toBe(true);
}

test.each([
  "workout out and back",
  "group deleted and undone",
  "member leaves and returns",
  "one-time photo opened",
  "new member after one-time photo expired",
])("preserves everyone's responses and limits visibility: %s", async scenario => {
  const group = state.groups[1];
  group.admins = ["a"];
  const workout = state.workouts[0];
  vi.useFakeTimers({ toFake: ["Date"] });
  const late = scenario === "new member after one-time photo expired";
  if (late) for (const item of state.groups) item.people = item.people.filter(p => p.id !== "c");
  if (scenario === "workout out and back") workout.people.push("c");
  if (late || scenario === "one-time photo opened")
    workout.photos.push({ id: "once", by: "a", once: true, seenBy: ["b"] });
  const read = async () => (await notes.GET(req({}), context("h"))).json();
  await notes.POST(req({ text: "here" }), context());
  for (const by of ["b", "a"]) {
    login(by);
    if (late && by === "a") {
      workout.photos[0].exhaustedIn = ["g", "h"];
      await PUT(req({ kind: "clap" }), context("h"));
    }
    await notes.POST(req({ text: "private " + by }), context("h"));
    await PUT(req({ kind: "heart" }), context("h"));
  }
  const original = await read();
  expect(original.comments).toHaveLength(2);
  expect(original.reactions).toHaveLength(2);
  if (scenario === "workout out and back") {
    login("c");
    await toggle(false);
    expect((await notes.GET(req({}), context("h"))).status).toBe(404);
    expect((await notes.POST(req({ text: "no" }), context("h"))).status).toBe(404);
    expect(await (await POST()).text()).not.toContain("private");
    login("a");
    await toggle(true);
  } else if (scenario === "group deleted and undone") {
    const result = await deleteGroup("h", "h");
    if (typeof result === "string") throw new Error(result);
    expect((await notes.GET(req({}), context("h"))).status).toBe(403);
    expect(await (await POST()).text()).not.toContain("private");
    expect(await undoGroup(result.undo)).toBe("h");
  } else if (scenario === "member leaves and returns") {
    login("b");
    const result = await changeRole("h", "b", "leave");
    if (typeof result === "string") throw new Error(result);
    expect((await notes.GET(req({}), context("h"))).status).toBe(403);
    login("a");
    expect(await read()).toMatchObject({ comments: [{ by: "a" }], reactions: [{ by: "a" }] });
    login("b");
    expect(await undoGroup(result.undo)).toBe("h");
  } else if (late) {
    vi.setSystemTime(Date.now() + 1000);
    state = changeMember(state, group, "a@example.test", { name: "C", email: "c@example.test" }, "unused");
    acceptInvitation("h", "c@example.test");
    login("c");
    expect(await read()).toMatchObject({ count: 0, comments: [], reactions: original.reactions });
    expect(await (await notes.GET(new Request("https://example.test?post=p"), context("h"))).json())
      .toMatchObject({ p: { count: 0 } });
  } else {
    login("c");
    expect(await read()).toEqual({ count: 2 });
    workout.photos[0].seenBy.push("c");
    expect(await read()).toEqual(original);
  }
  for (const by of ["a", "b"]) {
    login(by);
    expect(await read()).toEqual(original);
  }
  if (late) {
    login("c");
    await notes.POST(req({ text: "question" }), context("h"));
    login("a");
    await notes.POST(req({ text: "answer", replyTo: "c" }), context("h"));
    login("c");
    const joinedAt = state.groups[1].people.find(m => m.id === "c")!.joinedAt;
    expect(joinedAt).toBe(new Date().toISOString());
    const visible = { count: 2, comments: [{ text: "question" }, { text: "answer", at: joinedAt }] };
    expect(await read()).toMatchObject(visible);
    expect(await (await notes.GET(new Request("https://example.test?post=p"), context("h"))).json())
      .toMatchObject({ p: { count: 2 } });
    expect(await (await GET()).json()).toEqual({ unread: 1 });
    const bell = await (await POST()).json();
    expect(bell.rows).toMatchObject([{ kind: "reply", note: { text: "answer" } }]);
    expect(JSON.stringify(bell)).not.toContain("joinedAt");

    vi.setSystemTime(Date.now() + 1000);
    state.people.push({ ...state.people[0], id: "d", email: "d@example.test" });
    state = changeMember(state, state.groups[1], "a@example.test", { name: "D", email: "d@example.test" }, "d");
    acceptInvitation("h", "d@example.test");
    login("d");
    expect(await read()).toMatchObject({ count: 0, comments: [] });
    login("c");
    const left = await changeRole("h", "c", "leave");
    if (typeof left === "string") throw new Error(left);
    expect(await undoGroup(left.undo)).toBe("h");
    expect(await read()).toMatchObject(visible);
    login("a");
    await toggle(false);
    await toggle(true);
    login("c");
    expect(await read()).toMatchObject(visible);
    login("a");
    const old = original.comments[1];
    expect((await notes.DELETE(req({ id: old.id }), context("h"))).ok).toBe(true);
    expect((await notes.PATCH(req({ id: old.id, text: old.text }), context("h"))).ok).toBe(true);
    login("c");
    expect(await read()).toMatchObject(visible);
    state = syncResponses(state, { ...state, workouts: [{ ...state.workouts[0], photos: [] }] });
    expect(await read()).toMatchObject(visible);
    login("d");
    expect(await read()).toMatchObject({ count: 0, comments: [] });
    state = updateRole(state, "h", "c@example.test", "c", "leave");
    state = changeMember(state, state.groups[1], "a@example.test", { name: "C", email: "c@example.test" }, "unused");
    acceptInvitation("h", "c@example.test");
    login("c");
    expect(state.groups[1].people.find(m => m.id === "c")!.joinedAt).not.toBe(joinedAt);
    expect(await read()).toMatchObject({ count: 1, comments: [{ text: "question" }] });
    expect((await (await POST()).json()).rows).toEqual([]);
  }
  login("a");
  expect(await (await notes.GET(req({}), context())).json()).toMatchObject({ comments: [{ text: "here" }], reactions: [] });
});

test.each(["removed", "exhausted"])("a private photo %s while unshared keeps its old comments private on return", async mode => {
  const workout = state.workouts[0];
  workout.photos.push({ id: "once", by: "a", once: true, seenBy: ["b"] });
  await notes.POST(req({ text: "secret" }), context("h"));
  login("a");
  await toggle(false);
  const photos = mode === "removed" ? [] : [{ ...workout.photos[0], exhaustedIn: ["g"] }];
  state = syncResponses(state, { ...state, workouts: [{ ...state.workouts[0], photos }] });
  await toggle(true);
  login("c");
  expect(await (await notes.GET(req({}), context("h"))).text()).not.toContain("secret");
  login("b");
  expect(await (await notes.GET(req({}), context("h"))).text()).toContain("secret");
});

test("a late member can comment and react after exhaustion without seeing private text", async () => {
  const workout = state.workouts[0];
  workout.photos.push({ id: "once", by: "a", once: true, seenBy: ["b"] });
  await notes.POST(req({ text: "secret" }), context());
  workout.photos[0].exhaustedIn = ["g", "h"];
  login("c");
  expect(await (await notes.GET(req({}), context())).json()).toMatchObject({ comments: [] });
  expect((await PUT(req({ kind: "heart" }), context())).ok).toBe(true);
  const result = await notes.POST(req({ text: "new" }), context());
  expect(await result.json()).toMatchObject({ comments: [{ text: "new" }], reactions: [{ kind: "heart" }] });
  login("b");
  expect((await (await notes.GET(req({}), context())).json()).count).toBe(2);
});

test("making the same photo public opens its thread", async () => {
  const workout = state.workouts[0];
  const photo = { id: "once", by: "a", once: true, seenBy: [] };
  workout.photos.push(photo);
  login("a");
  await notes.POST(req({ text: "hello" }), context());
  state = syncResponses(state, { ...state, workouts: [{ ...workout, photos: [{ ...photo, once: false }] }] });
  login("b");
  expect(await (await notes.GET(req({}), context())).text()).toContain("hello");
});

test("the writer can delete their own comment after a photo becomes private", async () => {
  const { comments } = await (await notes.POST(req({ text: "old" }), context())).json();
  const { id } = comments[0];
  state.workouts[0].photos.push({ id: "once", by: "a", once: true, seenBy: [] });
  login("c");
  expect((await notes.DELETE(req({ id }), context())).status).toBe(403);
  login("b");
  expect(await (await notes.DELETE(req({ id }), context())).json()).toEqual({ count: 0 });
});

test("removing a private photo cannot reveal its comments in the thread or bell", async () => {
  const workout = state.workouts[0];
  workout.people.push("b", "c");
  workout.photos.push({ by: "a", id: "private", once: true, seenBy: ["b"] });
  await notes.POST(req({ text: "secret" }), context());
  const after = { ...workout, people: ["b", "c"], photos: [] };
  state = syncResponses(state, { ...state, workouts: [after] }, "a", new Date().toISOString());
  expect(await (await notes.GET(req({}), context())).text()).toContain("secret");
  login("c");
  expect(await (await notes.GET(req({}), context())).text()).not.toContain("secret");
  expect(await (await POST()).text()).not.toContain("secret");
  const result = await notes.POST(req({ text: "public" }), context());
  expect(await result.text()).not.toContain("secret");
});

test("opening the bell twice keeps hidden comments unread until shown", async () => {
  state.workouts[0].people.push("b");
  state.workouts[0].photos.push({ by: "a", id: "once", once: true, seenBy: ["c"] });
  login("c");
  await notes.POST(req({ text: "hidden" }), context());
  login("b");
  for (let i = 0; i < 2; i++) expect(await (await POST()).text()).not.toContain("hidden");
  state.workouts[0].photos[0].seenBy.push("b");
  expect(await (await GET()).json()).toEqual({ unread: 1 });
  expect((await (await POST()).json()).rows[0].unread).toBe(true);
  expect((await (await POST()).json()).rows[0].unread).toBe(false);
});

test("legacy participants never gain tags from unrelated edits", async () => {
  state.workouts[0].people.push("b");
  expect((await (await POST()).json()).rows).toEqual([]);
  const workouts = state.workouts.map(w => ({ ...w, people: [...w.people, "c"] }));
  state = syncResponses(state, { ...state, workouts }, "a", "2");
  expect((await (await POST()).json()).rows).toEqual([]);
  login("c");
  expect((await (await POST()).json()).rows[0].kind).toBe("tag");
});

test("retries with one submission id create one comment and reject conflicting reuse", async () => {
  const id = crypto.randomUUID();
  const send = (text: string) => notes.POST(req({ text, id }), context());
  await Promise.all([send("hello"), send("hello")]);
  expect((await (await send("hello")).json()).comments).toHaveLength(1);
  const retry = await notes.POST(req({ id, text: "hello", replyTo: "c" }), context());
  expect(retry.status).toBe(200);
  expect((await retry.json()).comments).toEqual([expect.objectContaining({ id, text: "hello", replyTo: null })]);
  expect((await send("different")).status).toBe(409);
  login("c");
  expect((await send("hello")).status).toBe(409);
});

test("group departure hides the same private text as workout departure", async () => {
  const { updateRole } = await import("@/lib/domain/groups");
  state.workouts[0].people.push("b", "c");
  state.workouts[0].photos.push({ by: "a", id: "private", once: true, seenBy: ["b"] });
  await notes.POST(req({ text: "secret" }), context());
  state = updateRole(state, "g", "a@example.test", "a", "leave");
  login("c");
  expect(await (await notes.GET(req({}), context())).text()).not.toContain("secret");
  expect(await (await POST()).text()).not.toContain("secret");
});

test("first bell uses each membership date until the account has a read time", async () => {
  login("a");
  const at = "2026-03-01T00:00:00Z";
  state.groups[0].people = [{ ...state.groups[0].people[0], joinedAt: "2026-04-01T00:00:00Z" },
    ...state.groups[0].people.slice(1)];
  state.responses = ["g", "h"].map(group => ({
    group, workout: "p", reactions: [{ by: "b", kind: "heart", at }],
    comments: [{ by: "b", id: group, text: "old", at, replyTo: null }],
  }));
  const poll = async () => (await (await GET()).json()).unread;
  expect(await poll()).toBe(2);
  state.people[0].bellReadAt = "2026-02-01T00:00:00Z";
  expect(await poll()).toBe(4);
  state.people[0].bellReadAt = undefined;
  const { rows } = await (await POST()).json();
  expect(rows).toHaveLength(4);
  expect(rows.filter((r: { unread: boolean }) => r.unread).map((r: { group: string }) => r.group)).toEqual(["h", "h"]);
  expect(await poll()).toBe(0);
});

test("polling only returns a count and opening limits the newest notices", async () => {
  const comments = Array.from({ length: 55 }, (_, i) => ({
    id: String(i), by: "b", at: new Date(i).toISOString(), text: "message", replyTo: null
  }));
  state.responses = [{ group: "g", workout: "p", comments, reactions: [] }];
  login("a");
  expect(await (await GET()).json()).toEqual({ unread: 55 });
  const { rows } = await (await POST()).json();
  expect(rows).toHaveLength(50);
  expect(rows[0].note.id).toBe("54");
});

test("feed batches omit text, locked reactions and workouts from other groups", async () => {
  await notes.POST(req({ text: "private" }), context());
  await PUT(req({ kind: "heart" }), context());
  const request = new Request("https://example.test?post=p&post=missing");
  const read = async () => (await notes.GET(request, context())).json();
  expect(await read()).toMatchObject({ p: { count: 1, comments: [], reactions: [{ kind: "heart" }] } });
  state.workouts[0].photos.push({ id: "once", by: "a", once: true, seenBy: [] });
  expect(await read()).toEqual({ p: { count: 1 } });
  state.workouts[0].shares.shift();
  expect(await read()).toEqual({});
});

test("membership starts on entry, stays per group, and undo restores the server-only timestamp", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  state = createGroup(state, "a@example.test", "Club", "club", "unused");
  const roster = () => state.groups.find(g => g.id === "club")!;
  const joined = (id: string) => roster().people.find(m => m.id === id)?.joinedAt;
  const created = new Date().toISOString();
  expect(joined("a")).toBe(created);
  state = changeMember(state, roster(), "a@example.test", { name: "B", email: "b@example.test" }, "unused");
  expect(joined("b")).toBeUndefined();
  vi.setSystemTime(Date.now() + 1000);
  acceptInvitation("club", "b@example.test");
  const accepted = new Date().toISOString();
  expect(joined("b")).toBe(accepted);
  vi.setSystemTime(Date.now() + 1000);
  state = enter(state, "club", "b@example.test");
  state = enter(state, "g", "b@example.test");
  expect(state.groups.find(group => group.id === "g")!.people[1].joinedAt).toBeUndefined();
  expect(joined("b")).toBe(accepted);
  login("a");
  const removed = await changeRole("club", "b", "remove");
  if (typeof removed === "string") throw new Error(removed);
  expect(await undoGroup(removed.undo)).toBe("club");
  expect(joined("b")).toBe(accepted);
  const deleted = await deleteGroup("club", "Club");
  if (typeof deleted === "string") throw new Error(deleted);
  expect(await undoGroup(deleted.undo)).toBe("club");
  expect(joined("a")).toBe(created);
  expect(joined("b")).toBe(accepted);
  expect(await (await groupMenu()).text()).not.toContain("joinedAt");
  expect(JSON.stringify([membersOf(state, "club"), historyOf(state, "club")])).not.toContain("joinedAt");
});

test("tagged members without a join date see only their own text after exhaustion", async () => {
  const workout = state.workouts[0];
  workout.photos.push({ id: "private", by: "a", once: true, seenBy: ["b"] });
  workout.people.push("c");
  await notes.POST(req({ text: "private" }), context());
  login("c");
  const read = async () => (await notes.GET(req({}), context())).json();
  expect(await read()).toEqual({ count: 1 });
  workout.photos[0].exhaustedIn = ["g", "h"];
  expect(await read()).toMatchObject({ comments: [] });
  await notes.POST(req({ text: "own" }), context());
  login("b");
  await notes.POST(req({ text: "answer", replyTo: "c" }), context());
  login("c");
  expect(await read()).toMatchObject({ comments: [{ text: "own" }], count: 1 });
  expect(await (await GET()).json()).toEqual({ unread: 0 });
});

test.each(["join", "tag"])("a later workout %s never reveals earlier private comments", async action => {
  vi.useFakeTimers({ toFake: ["Date"] });
  state.groups[0].people = state.groups[0].people.filter(m => m.id !== "c");
  state.workouts[0].shares = [{ group: "g", by: "a" }];
  state.workouts[0].photos.push({ id: "once", by: "a", once: true, seenBy: ["b"], exhaustedIn: ["g"] });
  await notes.POST(req({ text: "before" }), context());
  vi.setSystemTime(Date.now() + 1000);
  state = changeMember(state, state.groups[0], "a@example.test", { name: "C", email: "c@example.test" }, "unused");
  acceptInvitation("g", "c@example.test");
  await notes.POST(req({ text: "after" }), context());
  const workouts = action === "join" ? joinWorkout(state.workouts, "p", ["c"])
    : editWorkout(state.workouts, "p", "a", { add: ["c"] });
  state = syncResponses(state, { ...state, workouts }, action === "join" ? "c" : "a", new Date().toISOString());
  login("c");
  expect(await (await notes.GET(req({}), context())).json()).toMatchObject({ count: 1, comments: [{ text: "after" }] });
  const batch = new Request("https://example.test?post=p");
  expect(await (await notes.GET(batch, context())).json()).toMatchObject({ p: { count: 1 } });
  expect(await (await GET()).json()).toEqual({ unread: action === "join" ? 1 : 2 });
  const bell = await (await POST()).text();
  expect(bell).toContain("after");
  expect(bell).not.toContain("before");
});

test("only the writer can retry a delete during the original undo window", async () => {
  vi.useFakeTimers();
  const { comments: [note] } = await (await notes.POST(req({ text: "mine" }), context())).json();
  const remove = () => notes.DELETE(req({ id: note.id }), context());
  expect((await remove()).status).toBe(200);
  const deleted = state;
  login("c");
  expect((await remove()).status).toBe(404);
  login("b");
  vi.advanceTimersByTime(20_000);
  expect((await remove()).status).toBe(200);
  expect(state).toBe(deleted);
  vi.advanceTimersByTime(10_000);
  expect((await remove()).status).toBe(404);
});

test("an invitation lookup confirms only the signed-in recipient's current membership", async () => {
  const email = "b@example.test";
  state.groups[0] = { ...state.groups[0], admins: ["a"], people: [state.groups[0].people[0]] };
  state = addPeople(state, state.groups[0], "a@example.test", email, "new");
  const id = state.groups[0].invitations![0].id;
  const check = async (index = 1) => {
    const person = state.people[index];
    vi.mocked(identity).mockResolvedValue({ state, email: person.email!, version: "", person });
    const response = await checkAnswer(new Request("https://example.test/api/me/invitations?id=" + id));
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    return response.json();
  };
  expect(await check()).toMatchObject({ pending: true });
  expect(await check(0)).toEqual({ pending: false });
  state = respond(state, id, email, "accept");
  expect(await check()).toMatchObject({ pending: false, group: "g", person: "b" });
  expect(await check(0)).toEqual({ pending: false });
  state.groups[0].people.find(m => m.id === "b")!.left = true;
  expect(await check()).toEqual({ pending: false });
  expect(state.groups[0].entries).toHaveLength(1);
});
