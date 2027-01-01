import { beforeEach, expect, test, vi } from "vitest";
import { getSession } from "@/lib/session";
import { readState, updateState } from "@/lib/state";
import { pruneResponses, syncResponses } from "@/lib/domain/responses";
import type { State } from "@/lib/domain/types";
import { GET, POST } from "./route";
import * as notes from "@/app/api/groups/[group]/workouts/[id]/comments/route";
import { PUT as share } from "@/app/api/groups/[group]/workouts/[id]/shares/route";
import { PUT } from "@/app/api/groups/[group]/workouts/[id]/reaction/route";

vi.mock("@/lib/session", () => ({ getSession: vi.fn() }));
vi.mock("@/lib/state", () => ({ readState: vi.fn(), updateState: vi.fn() }));
let state: State;
const login = (id: string) => vi.mocked(getSession).mockResolvedValue({ email: id + "@example.test" });
const context = (group = "g") => ({ params: Promise.resolve({ group, id: "p" }) });
const req = (body: unknown) => new Request("https://example.test", {
  method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" }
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
