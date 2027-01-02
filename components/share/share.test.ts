import { toggleShare } from "@/app/api/groups/[group]/workouts/[id]/shares/toggle";
import { PUT as PUTStyle } from "@/app/api/groups/[group]/workouts/[id]/shares/message/route";
import { messageDraft } from "./draft";
import { PATCH } from "@/app/api/groups/[group]/workouts/[id]/route";
import { openOnce } from "@/lib/domain/workouts";
import { receipt, messageGroups } from "@/lib/domain/share";
import { expect, it, vi } from "vitest";
import { changeShare, destinations, keepsAccess, message, postGroup } from "@/lib/domain/share";
import { postsIn } from "@/lib/domain/posts";
import type { State } from "@/lib/domain/types";
import { PUT } from "@/app/api/groups/[group]/workouts/[id]/shares/route";
import { readState, updateState } from "@/lib/state";

function fixture(size = 4): State {
  const people = Array.from({ length: size }, (_, i) => ({
    id: String(i), email: i+"@example.invalid", joined: true, photo: null,
    language: null, theme: null, messages: {},
  }));
  const members = people.map(({ id }) => ({ id, name: "P"+id }));
  return { people, groups: [
    { id: "a", name: "A", admins: [], types: [], people: members },
    { id: "b", name: "B", admins: [], types: [], people: [{ id: "0", name: "Ana" }, members[2]] },
    { id: "c", name: "C", admins: [], types: [], people: members.slice(1) },
  ], workouts: [{
    id: "w", type: "escalada", createdBy: "1", people: ["0","1"], date: "2026-01-01",
    createdAt: "", notes: [], shares: [{ group: "a", by: "1" }],
    photos: [{ id: "hidden", by: "1", once: false, seenBy: [] },
      { id: "private", by: "0", once: true, seenBy: [] }],
  }] };
}

const share = (s: State) => changeShare(s,"a","w","0","b",true);

it("counts once on retry, filters names and photos, and follows edits", () => {
  const state = share(fixture());
  expect(share(state)).toBe(state);
  expect(destinations(state,"a","w","0").map(r => r.count)).toEqual([1,1]);
  expect(postsIn(state,"b","0")[0]).toMatchObject({ people:["0"], photos:[{id:"private"}] });
  const result = message(state,"b","w","0","es","link");
  expect(result).toEqual({ text:"Ana sumó Escalada 💪\nAna 1 · P2 0\nlink", photo:undefined });
  state.workouts[0].people.push("2");
  for (const id of ["a","b"]) expect(postsIn(state,id,"0")[0].people).toContain("2");
  expect(changeShare(state,"a","w","0","b",false).workouts).toHaveLength(1);
});

it("rejects outsiders, spectators and removing the last group", () => {
  for (const [me,target,on] of [["0","c",true],["2","b",true],["0","a",false]] as const)
    expect(() => changeShare(fixture(),"a","w",me,target,on)).toThrow();
});

it("returns the same absence for inaccessible and missing posts", () => {
  const s = fixture();
  s.groups.shift();
  expect(postGroup(s,"0@example.invalid","w")).toBeUndefined();
  expect(postGroup(s,"0@example.invalid","unknown")).toBeUndefined();
  expect(postGroup(share(fixture()),"0@example.invalid","w")).toBe("a");
});

it("formats four or twelve members and limits the optional line", () => {
  expect(message(fixture(),"a","w","0","en","link").text)
    .toBe("P0 logged Climbing with P1 💪\nP0 1 · P1 1 · P2 0 · P3 0\nlink");
  const large = message(fixture(12),"a","w","0","es","link").text;
  expect(large).toContain("P0 sumó Escalada con P1 💪\n1. P0 1\n1. P1 1\n3. P2 0");
  expect(large.split("\n")).toHaveLength(14);
  expect(message(fixture(),"a","w","0","en","link",{list:false,line:"🙂".repeat(281)}).text)
    .toBe("P0 logged Climbing with P1 💪\n"+"🙂".repeat(280)+"\nlink");
});


vi.mock("@/lib/session", () => ({ getSession: async () => ({ state: await readState(), email: "0@example.invalid" }) }));
vi.mock("@/lib/state", () => ({ readState: vi.fn(), updateState: vi.fn() }));

it("applies concurrent requests to the latest state and checks membership again", async () => {
  let state = fixture();
  vi.mocked(readState).mockResolvedValue(state);
  vi.mocked(updateState).mockImplementation(async change => {
    state = change(state);
    return state;
  });
  const put = (target: string, on: boolean) => PUT(new Request("https://example.invalid", {
    method: "PUT", body: JSON.stringify({ target, on }),
  }), { params: Promise.resolve({ group: "a", id: "w" }) });
  const responses = await Promise.all([put("b", true), put("b", true)]);
  expect(responses.map(r => r.status)).toEqual([200, 200]);
  expect(state.workouts[0].shares).toHaveLength(2);
  state.workouts[0].notes.push({ by: "1", text: "Author" });
  expect((await put("a", false)).status).toBe(403);
  expect(postsIn(state, "a", "1")[0]).toMatchObject({
    photos: expect.arrayContaining([expect.objectContaining({ id: "hidden" })]),
    notes: [{ by: "1", text: "Author" }],
  });
  state.groups[1].people.push({ id: "1", name: "Author" });
  const removed = await put("a", false);
  expect(await removed.json()).toMatchObject({ source: "b" });
  state = { ...fixture(), groups: fixture().groups.slice(1) };
  expect((await put("b", true)).status).toBe(403);
});

it("keeps preferences per person and group and checks access at write time", async () => {
  let state = share(fixture());
  vi.mocked(readState).mockResolvedValue(state);
  vi.mocked(updateState).mockImplementation(async change => state = change(state));
  const save = (body: unknown) => PUTStyle(new Request("https://example.invalid", {
    method: "PUT", body: JSON.stringify(body),
  }), { params: Promise.resolve({ group: "b", id: "w" }) });
  const style = { line: "Hi", photo: false, list: true };
  expect((await save({ ...style, list: 1 })).status).toBe(400);
  expect((await save(style)).status).toBe(200);
  expect(state.people[0].messages).toEqual({ b: style });
  expect(state.people[1].messages).toEqual({});
  const previews = messageGroups(state, "a", "w", "0", "en");
  expect(previews.map(p => p.id)).toEqual(["a","b"]);
  expect(previews[1].style).toEqual(style);
  expect(previews[1].sentence).toBe("Ana logged Climbing 💪");
  expect(previews[1].photo).toBeUndefined();
  await Promise.all([save({ line: "New" }), save({ list: false })]);
  expect(state.people[0].messages.b).toEqual({ line: "New", list: false, photo: false });
  expect((await save({ line: "" })).status).toBe(200);
  expect(state.people[0].messages.b.line).toBe("");
  state = fixture();
  expect((await save(style)).status).toBe(403);
});

it("keeps a photo attached only when mine and reusable, restoring blank sentences", () => {
  const state = fixture();
  state.workouts[0].photos[1].once = false;
  const result = message(state,"a","w","0","es","link",{ sentence:" ", list:false });
  expect(result).toEqual({ text:"P0 sumó Escalada con P1 💪\nlink",photo:"private" });
});

it("names a visiting workout type in the destination language without translating the custom name", () => {
  const state = fixture();
  state.groups[0].types.push({ id: "t1", name: "Remo", photo: null, shown: true });
  state.workouts[0].type = "t1";
  expect(message(share(state), "b", "w", "0", "en", "link", { list: false }).text)
    .toBe("Ana logged Remo 💪\nlink");
});

it("prefills only the sender's public note and preserves the group default", () => {
  const state = fixture();
  state.people[0].messages.a = { line: "saved", list: false, photo: true };
  const workout = state.workouts[0];
  workout.notes = [{ by: "1", text: "other" }, { by: "0", text: "mine" }];
  const preview = () => messageGroups(state, "a", "w", "0", "es")[0];
  expect(preview()).toMatchObject({ line: "", photo: undefined });
  expect(JSON.stringify(preview())).not.toMatch(/mine|other|private/);
  workout.photos[1].once = false;
  const own = workout.notes.pop()!;
  expect(preview().line).toBe("saved");
  workout.notes.push(own);
  expect(preview()).toMatchObject({ line: "mine", style: { line: "saved" } });
  expect(message(state,"a","w","0","es","link",{line:"edited"}).text).toContain("edited");
  const draft = messageDraft(preview());
  own.text = "new";
  expect(messageDraft(preview(), draft).line).toBe("new");
  const manual = { ...draft, manual: true, line: "edited" };
  expect(messageDraft(preview(), manual)).toMatchObject({ line: "edited", saved: "saved" });
  workout.photos[1].once = true;
  expect(messageDraft(preview(), manual).line).toBe("");
});

it("counts January 1 by the workout year and destination in rows, previews and messages", () => {
  const state = share(fixture());
  const january = state.workouts[0];
  state.workouts.push(
    { ...january, id: "previous", date: "2025-12-31", photos: [] },
    { ...january, id: "extra", shares: [{ group: "a", by: "0" }], photos: [] },
  );
  expect(destinations(state, "a", "w", "0").map(row => row.count)).toEqual([2, 1]);
  expect(messageGroups(state, "a", "w", "0", "en").map(group => group.list))
    .toEqual(["P0 2 · P1 2 · P2 0 · P3 0", "Ana 1 · P2 0"]);
  expect(message(state, "b", "w", "0", "es", "link").text).toContain("Ana 1 · P2 0");
  expect(message(state, "a", "previous", "0", "en", "link").text).toContain("P0 1 · P1 1");
});

it("lists companions from each destination even when absent in the source", () => {
  const state = share(fixture());
  expect(destinations(state, "b", "w", "0").map(row => row.others)).toEqual([["P1"], []]);
});

it("keeps exhausted photos and their notes out of new groups", () => {
  const state = fixture();
  state.workouts[0].notes = [{ by: "0", text: "private caption" }];
  for (const viewer of ["1", "2", "3"]) {
    state.workouts = openOnce(state.workouts, "private", viewer, ["0","1","2","3"]).workouts;
  }
  state.groups[0].people.push({ id: "late", name: "Late" });
  const shared = share(state);
  expect(postsIn(shared, "b", "2")[0]).toMatchObject({ photos: [], notes: [] });
  expect(postsIn(shared, "a", "2")[0].photos.some(photo => photo.id === "private" && photo.opened)).toBe(true);
});

it("updates the receipt group and yearly total after removing the original group", async () => {
  let state = share(fixture());
  state.groups[1].people.push({ id: "1", name: "Author" });
  state.workouts.push({ ...state.workouts[0], id: "extra", shares: [{ group: "b", by: "0" }] });
  vi.mocked(readState).mockResolvedValue(state);
  vi.mocked(updateState).mockImplementation(async change => state = change(state));
  const response = await PUT(new Request("https://example.invalid", {
    method: "PUT", body: JSON.stringify({ target: "a", on: false }),
  }), { params: Promise.resolve({ group: "a", id: "w" }) });
  const data = await response.json();
  expect(receipt(data)).toMatchObject({ id: "b", name: "B", count: 2 });
  expect(receipt(data)?.people.map(p => p.name)).toEqual(["Ana", "Author"]);
  const restored = await PUT(new Request("https://example.invalid", {
    method: "PUT", body: JSON.stringify({ target: "a", on: true, origin: "a" }),
  }), { params: Promise.resolve({ group: "b", id: "w" }) });
  expect(receipt(await restored.json())).toMatchObject({ id: "a", name: "A", count: 1 });
});

it("commits photo privacy and sharing together or leaves both unchanged", async () => {
  let state = fixture();
  const workout = state.workouts[0];
  workout.createdBy = "0";
  workout.photos[1].once = false;
  vi.mocked(readState).mockResolvedValue(state);
  vi.mocked(updateState).mockImplementation(async change => state = change(state));
  const edit = async (shares: Record<string, boolean>) => {
    const body = new FormData();
    body.set("data", JSON.stringify({ once: true, shares }));
    return PATCH(new Request("https://example.invalid", { method: "PATCH", body }),
      { params: Promise.resolve({ group: "a", id: "w" }) });
  };
  expect((await edit({ b: true, c: true })).status).toBe(403);
  expect(state.workouts[0]).toBe(workout);
  expect((await edit({ b: true })).ok).toBe(true);
  expect(postsIn(state,"b","2")[0].photos[0].once).toBe(true);
});

it("closes the editor when a save moves the post out of its source", async () => {
  let state = fixture();
  state.groups[1].people.push({ id: "1", name: "Former", left: true, leftAt: "2020-01-01T00:00:00Z" });
  state.workouts[0].createdBy = "0";
  vi.mocked(readState).mockResolvedValue(state);
  vi.mocked(updateState).mockImplementation(async change => state = change(state));
  const body = new FormData();
  body.set("data", JSON.stringify({ shares: { a: false, b: true } }));
  const result = await PATCH(new Request("https://example.invalid", { method: "PATCH", body }),
    { params: Promise.resolve({ group: "a", id: "w" }) });
  expect(result.status).toBe(403);
  expect(state.workouts[0].shares[0].group).toBe("a");
  state.groups[0].people[1].left = true;
  const moved = await PATCH(new Request("https://example.invalid", { method: "PATCH", body }),
    { params: Promise.resolve({ group: "a", id: "w" }) });
  expect(await moved.json()).toBeNull();
  expect(state.workouts[0].shares).toEqual([{ group: "b", by: "0", sharedAt: expect.any(String) }]);
  expect(postsIn(state, "b", "2")[0].people).toEqual(["0"]);
});

it("recognizes a previously exhausted photo without a stored marker when expanding its audience", () => {
  const state = fixture();
  state.workouts[0].photos[1].seenBy = ["1", "2", "3"];
  expect(postsIn(share(state), "b", "2")[0].photos).toEqual([]);
});

it("excludes former and deleted groups from sharing and refuses their IDs", () => {
  const state = fixture();
  state.groups[1].people[0].left = true;
  state.groups.push({ ...state.groups[0], id: "deleted", deleted: true });
  expect(destinations(state, "a", "w", "0").map(row => row.id)).toEqual(["a"]);
  for (const target of ["b", "deleted"]) {
    expect(() => changeShare(state, "a", "w", "0", target, true)).toThrow();
  }
});

it("does not let former authors share through a personal edit", async () => {
  const state = fixture();
  state.groups[0].people[0].left = true;
  state.workouts[0].createdBy = "0";
  vi.mocked(readState).mockResolvedValue(state);
  const body = new FormData();
  body.set("data", JSON.stringify({ shares: { b: true } }));
  const response = await PATCH(new Request("https://example.invalid", { method: "PATCH", body }),
    { params: Promise.resolve({ group: "a", id: "w" }) });
  expect(response.status).toBe(403);
});

it("shows row names only when the companions differ from the receipt", () => {
  const state = fixture();
  state.groups[1].people.push({ id: "1", name: "P1" });
  state.workouts[0].people.push("2");
  const rows = () => destinations(state, "a", "w", "0").map(row => row.showNames);
  expect(rows()).toEqual([false, false]);
  state.groups[1].people[2].name = "Bee";
  expect(rows()).toEqual([false, true]);
  state.groups[1].people.splice(1);
  expect(rows()).toEqual([false, false]);
  state.groups[1].people.push({ id: "1", name: "P1" });
  expect(rows()).toEqual([false, true]);
});

it("omits former members from destination names and receipts", () => {
  const state = fixture();
  state.groups[0].people[1].left = true;
  state.groups[1].people.push({ id: "1", name: "Former", left: true });
  expect(destinations(state, "a", "w", "0").map(row => row.others)).toEqual([[], []]);
});

it("restores the old share only while the workout is unchanged", () => {
  const state = share(fixture());
  const original = state.workouts[0].shares[1];
  original.sharedAt = "2025-01-01";
  state.groups[1].people.push({ id: "1", name: "Former", left: true, leftAt: "2025-02-01" });
  const removed = toggleShare(state, "a", "w", "0", "b", false);
  expect(toggleShare(removed, "a", "w", "0", "b", true).workouts[0].shares[1]).toEqual(original);
  removed.workouts[0].notes.push({ by: "1", text: "New" });
  expect(postsIn(toggleShare(removed, "a", "w", "0", "b", true), "b", "0")[0].people).toEqual(["0"]);
});

it("locks the last accessible group and never returns another participant's private group", () => {
  const state = share(fixture());
  const row = () => destinations(state, "a", "w", "0")[0];
  expect(keepsAccess(row().required, new Set(["b"]))).toBe(false);
  state.workouts[0].shares.push({ group: "c", by: "1" });
  expect(keepsAccess(row().required, new Set(["b"]))).toBe(true);
  expect(row().required.flat()).not.toContain("c");
  const moved = changeShare(state, "a", "w", "0", "a", false);
  expect(postsIn(moved, "c", "1")[0].photos[0].id).toBe("hidden");
});

it("treats a share after the undo window as new for former members", () => {
  const state = share(fixture());
  state.workouts[0].shares[1].sharedAt = "2025-01-01";
  state.groups[1].people.push({ id: "1", name: "Former", left: true, leftAt: "2025-02-01" });
  const removed = toggleShare(state, "a", "w", "0", "b", false);
  const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 181_000);
  try {
    const restored = toggleShare(removed, "a", "w", "0", "b", true);
    expect(postsIn(restored, "b", "0")[0].people).toEqual(["0"]);
  } finally {
    clock.mockRestore();
  }
});
