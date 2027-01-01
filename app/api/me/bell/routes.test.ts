import { beforeEach, expect, test, vi } from "vitest";
import { serve } from "@/app/api/photos/serve";
import { canRead } from "@/app/api/people/photos/photos";
import { mutate } from "@/app/api/groups/[group]/workouts/mutate";
import { undoGroup } from "@/app/g/[group]/admin/actions";
import { addPeople } from "@/lib/domain/groups";
import { findInvitation, respond, withdraw } from "@/lib/domain/invitations";
import { POST as answer } from "../invitations/route";
import { identity, getSession } from "@/lib/session";
import { readState, updateState } from "@/lib/state";
import { pruneResponses, syncResponses } from "@/lib/domain/responses";
import type { State } from "@/lib/domain/types";
import { GET, POST } from "./route";
import * as notes from "@/app/api/groups/[group]/workouts/[id]/comments/route";
import { PUT as share } from "@/app/api/groups/[group]/workouts/[id]/shares/route";
import { PUT } from "@/app/api/groups/[group]/workouts/[id]/reaction/route";

vi.mock("@/lib/session", () => ({ getSession: vi.fn(), identity: vi.fn() }));
vi.mock("@/lib/state", () => ({ HOME_GROUP: "entrenos", readState: vi.fn(), updateState: vi.fn() }));
let state: State;
const login = (id: string) => vi.mocked(getSession).mockResolvedValue({ email: id + "@example.test" });
const context = (group = "g") => ({ params: Promise.resolve({ group, id: "p" }) });
const req = (body: object) => new Request("https://example.test", {
  method: "POST", body: JSON.stringify("text" in body ? { id: crypto.randomUUID(), ...body } : body), headers: { "Content-Type": "application/json" }
});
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
  for (const handler of [GET, POST]) {
    const result = await (await handler()).json();
    expect(result.invitations).toEqual([{ id, group: "g", by: "a", count: 0, deferred: false }]);
    expect(result.groups).toEqual([]);
    expect(result.rows).toEqual([]);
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
    expect(await response.json()).toMatchObject({ invitations: [], groups: [], rows: [], entries: [] });
  }
});

test("removed accounts cannot read or change anything", async () => {
  state.groups = [];
  for (const handler of [GET, POST, notes.GET, notes.POST, notes.DELETE, notes.PATCH, PUT])
    expect((await (handler as typeof PUT)(req({}), context())).status).toBe(403);
});

test("retries, group isolation, text, ownership, undo and cleanup", async () => {
  await Promise.all(["fire", "heart"].map(kind => PUT(req({ kind }), context())));
  const text = "<em>hello</em>";
  const result = await (await notes.POST(req({ text }), context())).json();
  expect(result.reactions).toHaveLength(1);
  expect(result.comments[0].text).toBe(text);
  expect((await (await notes.GET(req({}), context("h"))).json()).comments).toEqual([]);
  expect((await (await GET()).json()).rows).toEqual([]);
  const { id } = result.comments[0];
  login("a");
  expect((await notes.DELETE(req({ id }), context())).status).toBe(403);
  expect((await (await GET()).json()).rows).toHaveLength(2);
  login("b");
  expect((await (await notes.DELETE(req({ id }), context())).json()).count).toBe(0);
  expect((await (await notes.PATCH(req({ id }), context())).json()).count).toBe(1);
  expect(pruneResponses({ ...state, workouts: [] }).responses).toEqual([]);
  state.workouts[0].shares.shift();
  expect(pruneResponses(state).responses).toEqual([]);
});

test("unopened photos hide text even in replies", async () => {
  expect((await notes.POST(req({ text: "x".repeat(281) }), context())).status).toBe(400);
  await notes.POST(req({ text: "hello" }), context());
  login("c");
  await notes.POST(req({ text: "secret", replyTo: "b" }), context());
  login("b");
  expect((await (await GET()).json()).rows[0].kind).toBe("reply");
  state.workouts[0].photos.push({ id: "f", once: true, by: "a", seenBy: [] });
  expect(await (await notes.GET(req({}), context())).json()).toEqual({ count: 2 });
  state.workouts[0].notes.push({ by: "a", text: "hidden caption" });
  expect(await (await GET()).text()).not.toMatch(/secret|hidden caption/);
  expect((await PUT(req({ kind: "clap" }), context())).status).toBe(403);
  state.workouts[0].photos[0].seenBy.push("b");
  expect(await (await GET()).text()).not.toContain("hidden caption");
  expect(await (await notes.GET(req({}), context())).text()).not.toContain("hidden caption");
});

test("tags use the actor and event time, grouped reactions clear on opening", async () => {
  const at = "2026-02-01T00:00:00.000Z";
  state = syncResponses(state, { ...state, workouts: state.workouts.map(w => ({ ...w, people: ["a", "b"] })) }, "a", at);
  expect((await (await GET()).json()).rows[0]).toMatchObject({ kind: "tag", at, by: "a" });
  await PUT(req({ kind: "clap" }), context());
  login("c");
  await PUT(req({ kind: "fire" }), context());
  login("a");
  const list = await (await POST()).json();
  expect(list.rows).toHaveLength(1);
  expect(list.rows[0].more).toBe(1);
  expect((await (await GET()).json()).read >= list.rows[0].at).toBe(true);
});

test("access is checked again when the write retries", async () => {
  vi.mocked(updateState).mockImplementation(async change => change({ ...state, groups: [] }));
  expect((await notes.POST(req({ text: "test" }), context())).status).toBe(403);
  expect((await POST()).status).toBe(403);
});

test("changing and withdrawing a reaction leaves no notification", async () => {
  for (const kind of ["strong", "laugh", "clap", null]) {
    const data = await (await PUT(req({ kind }), context())).json();
    expect(data.reactions.map((r: { kind: string }) => r.kind)).toEqual(kind ? [kind] : []);
  }
  login("a");
  expect((await (await GET()).json()).rows).toEqual([]);
});

test("bell includes the originating group's custom type and picture for each viewer", async () => {
  const type = { id: "rowing", name: "Remo", photo: "boat", shown: true };
  state.groups[1].types.push(type);
  state.workouts[0].type = type.id;
  await PUT(req({ kind: "fire" }), context("h"));
  login("a");
  const { groups, rows } = await (await GET()).json();
  expect(rows[0].group).toBe("h");
  expect(groups[1].types).toContainEqual({ ...type, own: true });
  expect(groups[0].types).toContainEqual({ ...type, own: false });
});

test("unsharing clears only the destination thread even after sharing again", async () => {
  await notes.POST(req({ text: "keep" }), context());
  await notes.POST(req({ text: "remove" }), context("h"));
  login("a");
  for (const on of [false, true]) {
    const request = new Request("https://example.test", {
      method: "PUT", body: JSON.stringify({ target: "h", on }),
    });
    expect((await share(request, context())).ok).toBe(true);
  }
  expect((await (await notes.GET(req({}), context())).json()).count).toBe(1);
  expect((await (await notes.GET(req({}), context("h"))).json()).count).toBe(0);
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
  expect(await (await GET()).text()).not.toContain("secret");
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
  expect((await (await GET()).json()).rows).toMatchObject([{ unread: true, note: { text: "hidden" } }]);
  expect((await (await POST()).json()).rows[0].unread).toBe(true);
  expect((await (await GET()).json()).rows[0].unread).toBe(false);
});

test("legacy participants never gain tags from unrelated edits", async () => {
  state.workouts[0].people.push("b");
  expect((await (await GET()).json()).rows).toEqual([]);
  const workouts = state.workouts.map(w => ({ ...w, people: [...w.people, "c"] }));
  state = syncResponses(state, { ...state, workouts }, "a", "2");
  expect((await (await GET()).json()).rows).toEqual([]);
  login("c");
  expect((await (await GET()).json()).rows[0].kind).toBe("tag");
});

test("retries with one submission id create one comment and reject conflicting reuse", async () => {
  const id = crypto.randomUUID();
  const send = (text: string) => notes.POST(req({ text, id }), context());
  await Promise.all([send("hello"), send("hello")]);
  expect((await (await send("hello")).json()).comments).toHaveLength(1);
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
  expect(await (await GET()).text()).not.toContain("secret");
});
