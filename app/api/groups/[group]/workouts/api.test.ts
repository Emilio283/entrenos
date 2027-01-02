import "@/lib/testing/cookies";
import { today } from "@/lib/today";
import * as store from "@/lib/state";
import * as storage from "@/lib/storage";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import sharp from "sharp";
import { beforeEach, expect, test, vi } from "vitest";
import { startSession } from "@/lib/session";
import { updateState, readState } from "@/lib/state";
import { readPhoto } from "@/lib/storage";
import { GET } from "@/app/api/photos/[photo]/route";
import { POST as open } from "@/app/api/photos/[photo]/open/route";
import { shareWorkout } from "@/lib/domain/workouts";
import { workoutsIn } from "@/lib/domain/visibility";
import { mutate } from "./mutate";

vi.mock("@/lib/today", () => ({ today: vi.fn(async () => "2026-01-01") }));

beforeEach(async () => {
  const dir = mkdtempSync(tmpdir() + "/workout-");
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("LOCAL_DATA_DIR", dir);
  vi.stubEnv("SESSION_SECRET", crypto.randomUUID());
  return () => {
    rmSync(dir, { recursive: true });
    vi.unstubAllEnvs();
  };
});

function image() {
  return sharp({ create: { width: 2, height: 2, channels: 3, background: "white" } }).jpeg().toBuffer();
}

async function signIn() {
  const { people: [a,b] } = await updateState(s => ({
    ...s, people: s.people.map(p => ({ ...p, email: p.id, name: p.id })),
  }));
  await startSession(a.id);
  return { a, b };
}

test("only enabled group types can be selected, but edits can retain hidden types", async () => {
  await signIn();
  const setTypes = (shown: boolean) => updateState(state => ({
    ...state,
    groups: state.groups.map(group => ({
      ...group, types: [{ id: "rowing", name: "Rowing", photo: null, shown }],
    })),
  }));
  const submit = (action: "save" | "edit", type: string, id = "row") => {
    const body = new FormData();
    body.set("data", JSON.stringify({ id, type }));
    return mutate(new Request("https://example.test", { method: "POST", body }),
      "entrenos", action, action === "edit" ? id : undefined);
  };
  await setTypes(true);
  expect((await submit("save", "gym")).status).toBe(400);
  expect((await submit("save", "rowing")).ok).toBe(true);
  await setTypes(false);
  const hidden = await submit("save", "rowing", "new");
  expect(hidden.status).toBe(400);
  expect(await hidden.json()).toEqual({ error: "type_removed" });
  expect((await submit("edit", "rowing")).ok).toBe(true);
  expect((await submit("edit", "otro")).ok).toBe(true);
  expect((await submit("edit", "rowing")).status).toBe(400);
});

test("retry, replace, leave and undo a shared workout", async () => {
  const { a, b } = await signIn();
  const jpeg = await image();
  const run = (action: Parameters<typeof mutate>[2], bytes = new Uint8Array(jpeg)) => {
    const body = new FormData();
    body.set("data", JSON.stringify(action === "save" ? { id:"w", type:"gym", people:[b.id] } :
      action === "join" ? { once: true, note: "Private" } : { type: "gym" }));
    body.set("photo", new Blob([bytes], {type:"image/jpeg"}));
    return mutate(new Request("https://example.test",{method:"POST",body}), "entrenos", action, "w");
  };
  expect((await run("save",new Uint8Array([255,216,255]))).status).toBe(400);
  const post = await (await run("save")).json();
  expect(post.people).toEqual([a.id,b.id]);
  expect(await (await run("save")).json()).toEqual(post);
  expect((await readState()).workouts).toHaveLength(1);
  expect((await run("edit")).ok).toBe(true);
  expect(await readPhoto("photos/"+post.photos[0].id+".jpg")).toBeNull();
  const conflict = await run("join");
  expect(conflict.status).toBe(409);
  expect(await conflict.json()).toEqual({ error: "already_attached" });
  expect((await readState()).workouts[0].notes).toEqual([]);
  await startSession(b.id);
  expect((await run("edit")).status).toBe(403);
  expect((await run("rejoin")).ok).toBe(false);
  expect((await run("join")).ok).toBe(true);
  const before = await updateState(state => ({
    ...state,
    groups: state.groups.map(g => ({ ...g, people: g.people.filter(p => p.id !== a.id) })),
    workouts: state.workouts.map(w => ({ ...w, shares: [...w.shares, { group: "other", by: a.id }] })),
  }));
  expect((await run("leave")).ok).toBe(true);
  expect((await readState()).workouts[0].people).toEqual([a.id]);
  expect((await run("rejoin")).ok).toBe(true);
  const restored = (await readState()).workouts;
  expect(restored).toEqual(before.workouts);
  expect(await readPhoto("photos/" + restored[0].photos[1].id + ".jpg")).not.toBeNull();
});

test("notes count graphemes and normalized line breaks and belong to the session", async () => {
  const { a, b } = await signIn();
  const submit = (action: "save" | "join" | "edit", note: unknown) => {
    const body = new FormData();
    body.set("data", JSON.stringify({ note, by: a.id, ...(action === "save" && { type: "gym" }) }));
    return mutate(new Request("https://example.test", { method: "POST", body }), "entrenos", action, "n");
  };
  const text = "🏋🏽‍♀️".repeat(250);
  for (const invalid of [text + "a", "a\nb\nc\nd\ne", { by: b.id, text }]) {
    expect((await submit("save", invalid)).status).toBe(400);
  }
  const first = { by: a.id, text };
  expect((await (await submit("save", " " + text + " ")).json()).notes).toEqual([first]);
  await startSession(b.id);
  const second = { by: b.id, text: "a\nb\nc\nd" };
  expect((await (await submit("join", " a\r\nb\nc\nd ")).json()).notes).toEqual([first, second]);
  expect((await (await submit("edit", "  ")).json()).notes).toEqual([first]);
  expect((await readState()).workouts[0].notes).toEqual([first]);
});

test("a second workout on the same day saves without asking about my own", async () => {
  await signIn();
  const save = (id: string) => {
    const body = new FormData();
    body.set("data", JSON.stringify({ type: "gym" }));
    return mutate(new Request("https://example.test", { method: "POST", body }), "entrenos", "save", id);
  };
  expect((await save("morning")).ok).toBe(true);
  expect((await save("evening")).ok).toBe(true);
  expect((await readState()).workouts).toHaveLength(2);
});

test("a concurrent shared log needs confirmation and later edits preserve new joins", async () => {
  const { a, b } = await signIn();
  const c = (await readState()).people[2];
  const send = (action: "save" | "edit" | "join", id: string, data: object) => {
    const body = new FormData();
    body.set("data", JSON.stringify(data));
    return mutate(new Request("https://example.test", { method: "POST", body }), "entrenos", action, id);
  };
  expect((await send("save", "one", { type: "gym", people: [b.id] })).ok).toBe(true);
  await startSession(b.id);
  const draft = { type: "gym", people: [a.id] };
  expect((await send("save", "two", draft)).status).toBe(409);
  expect((await readState()).workouts).toHaveLength(1);
  expect((await send("save", "two", { ...draft, confirmed: ["one"] })).ok).toBe(true);
  await startSession(c.id);
  await send("join", "one", { note: "Keep" });
  await startSession(a.id);
  const edit = await send("edit", "one", { remove: [b.id] });
  expect(await edit.json()).toMatchObject({ people: [a.id, c.id], notes: [{ by: c.id, text: "Keep" }] });
  expect((await (await send("edit", "one", { add: [b.id] })).json()).people).toEqual([a.id,c.id,b.id]);
});

test("solo undo restores the contribution once and expired entries are collected on the next write", async () => {
  await signIn();
  const jpeg = new Blob([new Uint8Array(await image())], { type: "image/jpeg" });
  const send = (action: Parameters<typeof mutate>[2], id: string) => {
    const body = new FormData();
    body.set("data", JSON.stringify({ type: "gym", note: "Solo", once: true }));
    if (action === "save" && id === "solo") body.set("photo", jpeg);
    return mutate(new Request("https://example.test", { method: "POST", body }), "entrenos", action, id);
  };
  await send("save", "solo");
  const { responses, workouts: before } = await updateState(state => ({
    ...state, responses: [{
      group: "entrenos", workout: "solo", tags: [], locks: [],
      comments: [{ id: "c", by: state.people[1].id, text: "saved", replyTo: null, at: "1" }],
      reactions: [{ by: state.people[1].id, kind: "fire", at: "2" }],
    }],
  }));
  const path = "photos/" + before[0].photos[0].id + ".jpg";
  await send("leave", "solo");
  expect((await readState()).workouts).toEqual([]);
  expect((await send("rejoin", "solo")).ok).toBe(true);
  expect((await readState()).workouts).toEqual(before);
  expect((await readState()).responses).toEqual(responses);
  expect(await readPhoto(path)).not.toBeNull();
  expect((await send("rejoin", "solo")).ok).toBe(false);
  await send("leave", "solo");
  const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 181_000);
  try {
    expect((await send("rejoin", "solo")).ok).toBe(false);
    await send("save", "new");
    expect(await readPhoto(path)).toBeNull();
  } finally {
    clock.mockRestore();
  }
});

test("workout writes record tags, skip self-joins and clean up removed shares", async () => {
  const { a, b } = await signIn();
  const run = (action: Parameters<typeof mutate>[2], people: string[] = []) => {
    const body = new FormData();
    body.set("data", JSON.stringify({ id: "tagged", type: "gym", people }));
    return mutate(new Request("https://example.test", { method: "POST", body }), "entrenos", action, "tagged");
  };
  expect((await run("save", [b.id])).ok).toBe(true);
  expect((await readState()).responses).toMatchObject([
    { group: "entrenos", workout: "tagged", tags: [{ by: a.id, to: b.id }] },
  ]);
  await startSession(b.id);
  expect((await run("leave")).ok).toBe(true);
  expect((await run("join")).ok).toBe(true);
  expect((await readState()).responses?.[0].tags).toEqual([]);
  await startSession(a.id);
  expect((await run("remove")).ok).toBe(true);
  expect((await readState()).responses).toEqual([]);
});

test("a former author can edit and delete their own workout without group access", async () => {
  const { a, b } = await signIn();
  const submit = (action: "edit" | "save" | "remove", fields = {}) => {
    const body = new FormData();
    body.set("data", JSON.stringify({ id: "history", type: "gym", ...fields }));
    return mutate(new Request("https://example.test", { method: "POST", body }), "entrenos", action, "history");
  };
  expect((await submit("save")).ok).toBe(true);
  await updateState(s => ({ ...s, groups: s.groups.map(group => ({ ...group,
    people: group.people.map(person => person.id === a.id ? { ...person, left: true } : person),
  })) }));
  expect((await submit("save")).status).toBe(403);
  expect((await submit("edit", { add: [b.id] })).ok).toBe(false);
  expect((await submit("edit", { type: "cardio" })).ok).toBe(true);
  expect((await readState()).workouts[0].type).toBe("cardio");
  await startSession(b.id);
  expect((await submit("edit", { add: [a.id] })).ok).toBe(false);
  await startSession(a.id);
  expect((await submit("remove")).ok).toBe(true);
  expect((await readState()).workouts).toEqual([]);
});

test("a former author removing participation keeps their partner's workout", async () => {
  const { a, b } = await signIn();
  const body = new FormData();
  body.set("data", JSON.stringify({ id: "shared", type: "gym", people: [b.id], note: "mine" }));
  const request = new Request("https://example.test", { method: "POST", body });
  expect((await mutate(request, "entrenos", "save")).ok).toBe(true);
  await updateState(s => ({ ...s, groups: s.groups.map(g => ({ ...g,
    people: g.people.map(p => p.id === a.id ? { ...p, left: true } : p),
  })) }));
  expect((await mutate(request, "entrenos", "remove", "shared")).ok).toBe(true);
  expect((await readState()).workouts).toMatchObject([{ people: [b.id], notes: [] }]);
});

test("resuming a draft under another account cannot post it", async () => {
  const { a, b } = await signIn();
  await startSession(b.id);
  const request = new Request("https://example.test", { method: "POST", headers: { "X-Author": a.id } });
  expect((await mutate(request, "entrenos", "save")).status).toBe(401);
  expect((await readState()).workouts).toHaveLength(0);
});

function submit(action: Parameters<typeof mutate>[2], data: object, photo?: Blob | null, group = "entrenos") {
  const body = new FormData();
  body.set("data", JSON.stringify(data));
  if (photo !== undefined) body.set("photo", photo ?? "");
  return mutate(new Request("https://example.test", { method: "POST", body }), group, action, "shared");
}

test.each([true, false])("removing a person deletes their photo only after a confirmed successful edit (once %s)", async once => {
  const { a, b } = await signIn();
  await submit("save", { type: "gym", people: [b.id] });
  await startSession(b.id);
  const jpeg = new Blob([new Uint8Array(await image())], { type: "image/jpeg" });
  const joined = await (await submit("join", { once }, jpeg)).json();
  const id = joined.photos[0].id;
  const path = "photos/" + id + ".jpg";
  await startSession(a.id);
  const before = await readState();
  const remove = [b.id];
  expect((await submit("edit", { remove })).status).toBe(409);
  expect((await submit("edit", { remove, removePhotos: ["stale"] })).status).toBe(409);
  const edit = { remove, removePhotos: [id] };
  expect((await submit("edit", { ...edit, shares: { unknown: true } })).status).toBe(403);
  expect(await readState()).toEqual(before);
  expect(await readPhoto(path)).not.toBeNull();
  const saved = await submit("edit", edit);
  expect(saved.ok).toBe(true);
  expect((await readState()).workouts[0]).toMatchObject({ people: [a.id], photos: [] });
  expect(await readPhoto(path)).toBeNull();
});

test("an author who left the workout cannot change it or remove its last participant", async () => {
  const { b } = await signIn();
  await submit("save", { type: "gym", people: [b.id] });
  expect((await submit("leave", {})).ok).toBe(true);
  const before = await readState();
  expect((await submit("edit", { remove: [b.id] })).status).toBe(403);
  expect((await submit("edit", { type: "otro", note: "Changed" })).status).toBe(403);
  expect((await submit("remove", {})).status).toBe(403);
  expect(await readState()).toEqual(before);
});

test("replacing a private photo keeps its privacy when once is omitted", async () => {
  await signIn();
  const jpeg = new Blob([new Uint8Array(await image())], { type: "image/jpeg" });
  await submit("save", { type: "gym", once: true }, jpeg);
  const edit = await submit("edit", {}, jpeg);
  expect((await edit.json()).photos[0].once).toBe(true);
});

test("a direct upload strips embedded location data on the server", async () => {
  await signIn();
  const tagged = await sharp(await image()).withExif({
    IFD3: { GPSLatitudeRef: "N", GPSLatitude: "1/1 2/1 3/1" },
  }).toBuffer();
  expect((await sharp(tagged).metadata()).exif).toBeDefined();
  const response = await submit("save", { type: "gym" }, new Blob([new Uint8Array(tagged)], { type: "image/jpeg" }));
  const { photos } = await response.json();
  const saved = await readPhoto("photos/" + photos[0].id + ".jpg");
  const metadata = await sharp(await new Response(saved).arrayBuffer()).metadata();
  expect(metadata.format).toBe("jpeg");
  expect(metadata.exif).toBeUndefined();
});

test("removing a private photo requires an explicit choice for its note", async () => {
  await signIn();
  const photo = new Blob([new Uint8Array(await image())], { type: "image/jpeg" });
  await submit("save", { type: "gym", once: true, note: "Private" }, photo);
  const before = await readState();
  expect((await submit("edit", {}, null)).status).toBe(409);
  expect(await readState()).toEqual(before);
  expect((await submit("edit", { note: "" }, null)).ok).toBe(true);
  expect((await readState()).workouts[0]).toMatchObject({ notes: [], photos: [] });
});

test("draft saves and joins reject another session before writing", async () => {
  const { a, b } = await signIn();
  await submit("save", { type: "gym", owner: a.id });
  const before = await readState();
  await startSession(b.id);
  for (const action of ["save", "join"] as const) {
    const result = await submit(action, { type: "gym", owner: a.id });
    expect(result.status).toBe(409);
    expect(await result.json()).toEqual({ error: "wrong_account" });
  }
  expect(await readState()).toEqual(before);
});

async function depart(group: string, by: string) {
  return updateState(s => ({ ...s, groups: s.groups.map(g => g.id !== group ? g : {
    ...g, people: g.people.map(p => p.id === by ? { ...p, left: true, leftAt: new Date().toISOString() } : p),
  }) }));
}

test.each([true, false])("former participant removes only their own contribution (author %s)", async author => {
  const { a, b } = await signIn();
  const jpeg = new Blob([new Uint8Array(await image())], { type: "image/jpeg" });
  await submit("save", { type: "gym", note: "First" }, jpeg);
  await startSession(b.id);
  await submit("join", { note: "Second" }, jpeg);
  const [me, other] = author ? [a, b] : [b, a];
  await startSession(me.id);
  const before = await depart("entrenos", me.id);
  const photos = before.workouts[0].photos;
  for (const data of [{ note: "late" }, { remove: [other.id] }, { once: true }]) {
    expect((await submit("edit", data)).status).toBe(403);
  }
  expect((await submit("edit", {}, jpeg)).status).toBe(403);
  expect((await submit("join", {}, jpeg)).status).toBe(403);
  expect((await submit("remove", {})).status).toBe(204);
  const kept = (await readState()).workouts[0];
  expect(kept.people).toEqual([other.id]);
  expect(kept.notes.map(n => n.by)).toEqual([other.id]);
  expect(kept.photos).toEqual(photos.filter(p => p.by === other.id));
  for (const p of photos) expect(!!await readPhoto("photos/" + p.id + ".jpg")).toBe(p.by === other.id);
  await depart("entrenos", other.id);
  await startSession(other.id);
  expect((await submit("remove", {})).status).toBe(204);
  expect((await readState()).workouts).toEqual([]);
});

test("deleted groups refuse edits, uploads and photo reads", async () => {
  await signIn();
  const jpg = new Blob([new Uint8Array(await image())], { type: "image/jpeg" });
  const saved = await (await submit("save", { type: "gym" }, jpg)).json();
  const before = await updateState(s => ({ ...s, groups: s.groups.map(g => ({ ...g, deleted: true })) }));
  expect((await submit("edit", { type: "otro" })).status).toBe(403);
  expect((await submit("join", {}, jpg)).status).toBe(403);
  expect((await getPhoto(saved.photos[0].id)).status).toBe(403);
  expect(await readState()).toEqual(before);
});

function getPhoto(photo: string) {
  return GET(new Request("https://example.test"), { params: Promise.resolve({ photo }) });
}

test.each(["entrenos", "other"])("history freezes before later activity in the other group, leaving %s first", async first => {
  const { a, b } = await signIn();
  const jpeg = new Blob([new Uint8Array(await image())], { type: "image/jpeg" });
  const saved = await (await submit("save", { type: "gym" }, jpeg)).json();
  const second = first === "entrenos" ? "other" : "entrenos";
  const { people: [, , c] } = await updateState(s => ({
    ...s, groups: [...s.groups, { ...s.groups[0], id: "other" }],
    workouts: s.workouts.map(w => ({ ...w, shares: [...w.shares, { group: "other", by: a.id }] })),
  }));
  await depart(first, a.id);
  await depart(first, c.id);
  await startSession(c.id);
  const joined = await (await submit("join", { note: "Later" }, jpeg, second)).json();
  const later = joined.photos[1].id;
  await depart(second, a.id);
  await depart(second, b.id);
  await startSession(b.id);
  const state = await readState();
  expect(workoutsIn(state, first)[0]).toMatchObject({ people: [a.id], photos: [{ id: saved.photos[0].id }], notes: [] });
  expect(workoutsIn(state, second)[0].people).toEqual([a.id, c.id]);
  expect((await getPhoto(saved.photos[0].id)).ok).toBe(true);
  expect((await getPhoto(later)).status).toBe(403);
});

test("changing a former participant's type keeps their teammate's count, type and attachments", async () => {
  const { a, b } = await signIn();
  const jpeg = new Blob([new Uint8Array(await image())], { type: "image/jpeg" });
  await submit("save", { type: "gym", note: "A" }, jpeg);
  await startSession(b.id);
  await submit("join", { note: "B" }, jpeg);
  await depart("entrenos", b.id);
  const response = await submit("edit", { type: "otro" });
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ type: "otro", people: [b.id], photos: [{ by: b.id }] });
  const { workouts } = await readState();
  expect(workouts.filter(w => w.people.includes(a.id))).toMatchObject([{ type: "gym", photos: [{ by: a.id }] }]);
  expect(workouts.filter(w => w.people.includes(b.id))).toHaveLength(1);
});

test("a later share of an older workout does not expose someone who already left", async () => {
  const { a, b } = await signIn();
  const photo = new Blob([new Uint8Array(await image())], { type: "image/jpeg" });
  const saved = await (await submit("save", { type: "gym", people: [b.id] }, photo)).json();
  const state = await updateState(s => ({
    ...s,
    groups: [...s.groups, { ...s.groups[0], id: "other", people: s.groups[0].people.map(p =>
      p.id === a.id ? { ...p, left: true as const, leftAt: "2026-06-01T00:00:00.000Z" } : p) }],
    workouts: shareWorkout(s.workouts.map(w => ({ ...w, createdAt: "2026-01-01T00:00:00.000Z" })),
      saved.id, { group: "other", by: b.id }),
  }));
  expect(workoutsIn(state, "other")[0]).toMatchObject({ people: [b.id], photos: [], createdBy: "" });
});

test("later attachments and notes stay in the active group, including direct reads", async () => {
  const { a, b } = await signIn();
  const jpg = new Blob([new Uint8Array(await image())], { type: "image/jpeg" });
  await submit("save", { type: "gym" });
  const { people: [, , c] } = await updateState(s => ({
    ...s, groups: [...s.groups, { ...s.groups[0], id: "other", people: s.groups[0].people.filter(p => p.id !== b.id) }],
    workouts: s.workouts.map(w => ({ ...w, shares: [...w.shares, { group: "other", by: a.id }] })),
  }));
  await depart("entrenos", a.id);
  await depart("entrenos", c.id);
  const changed = await (await submit("edit", { note: "Later", add: [c.id] }, jpg, "other")).json();
  const photo = changed.photos[0].id;
  expect((await getPhoto(photo)).status).toBe(200);
  await startSession(b.id);
  expect((await getPhoto(photo)).status).toBe(403);
  expect(workoutsIn(await readState(), "entrenos")[0]).toMatchObject({ people: [a.id], photos: [], notes: [] });
  const joined = await (await submit("join", { note: "Local" }, jpg)).json();
  expect(joined).toMatchObject({ people: [a.id, b.id], photos: [{ by: b.id }], notes: [{ by: b.id, text: "Local" }] });
});

test("a replacement in another group does not uncover the note of a one-time photo", async () => {
  const { a } = await signIn();
  const jpg = new Blob([new Uint8Array(await image())], { type: "image/jpeg" });
  await submit("save", { type: "gym", once: true, note: "Private" }, jpg);
  await updateState(s => ({
    ...s, groups: [...s.groups, { ...s.groups[0], id: "other" }],
    workouts: s.workouts.map(w => ({ ...w, shares: [...w.shares, { group: "other", by: a.id }] })),
  }));
  await depart("entrenos", a.id);
  expect((await submit("edit", {}, jpg, "other")).ok).toBe(true);
  expect(workoutsIn(await readState(), "entrenos")[0]).toMatchObject({ photos: [], notes: [] });
});

async function sharedHistory() {
  const { a, b } = await signIn();
  const photo = new Blob([new Uint8Array(await image())], { type: "image/jpeg" });
  await submit("save", { type: "gym", note: "First" }, photo);
  await startSession(b.id);
  await submit("join", { note: "Second" }, photo);
  const { people: [, , c, viewer] } = await updateState(s => ({
    ...s,
    groups: [...s.groups, { ...s.groups[0], id: "other", people: s.groups[0].people.slice(0, 3) }],
    workouts: s.workouts.map(w => ({ ...w, shares: [...w.shares, { group: "other", by: a.id }] })),
  }));
  await depart("entrenos", a.id);
  return { a, b, c, viewer, photo };
}

test.each(["a", "b"] as const)("undo by %s in the other group restores the same history", async key => {
  const setup = await sharedHistory();
  const by = setup[key].id;
  const before = (await readState()).workouts[0];
  const photo = before.photos.find(p => p.by === by)!;
  await startSession(by);
  expect((await submit("leave", {}, undefined, "other")).status).toBe(204);
  expect((await submit("rejoin", {}, undefined, "other")).ok).toBe(true);
  await startSession(setup.viewer.id);
  const state = await readState();
  expect(state.workouts[0].shares).toEqual(before.shares);
  const post = workoutsIn(state, "entrenos")[0];
  expect(post.people).toContain(by);
  expect(post.notes).toContainEqual(before.notes.find(n => n.by === by));
  expect((await getPhoto(photo.id)).status).toBe(200);
});

test("current members' new contributions stay visible alongside a former member's history", async () => {
  const { a, c, viewer, photo } = await sharedHistory();
  await startSession(a.id);
  await submit("edit", { note: "Hidden" }, photo, "other");
  await startSession(c.id);
  const joined = await (await submit("join", { note: "Visible" }, photo, "other")).json();
  await startSession(viewer.id);
  const post = workoutsIn(await readState(), "entrenos")[0];
  expect(post.people).toContain(c.id);
  expect(post.notes).toContainEqual({ by: c.id, text: "Visible" });
  expect(post.notes.some(n => n.by === a.id)).toBe(false);
  for (const p of joined.photos) expect((await getPhoto(p.id)).status).toBe(p.by === a.id ? 403 : 200);
});

test("undo cannot reveal a private contribution when another former member edits meanwhile", async () => {
  const { a, b, viewer, photo } = await sharedHistory();
  await depart("entrenos", b.id);
  await startSession(a.id);
  const edited = await (await submit("edit", { note: "Hidden" }, photo, "other")).json();
  await submit("leave", {}, undefined, "other");
  await startSession(b.id);
  await submit("edit", { note: "Changed" }, undefined, "other");
  await startSession(a.id);
  expect((await submit("rejoin", {}, undefined, "other")).ok).toBe(true);
  await startSession(viewer.id);
  expect((await getPhoto(edited.photos.find((p: { by: string }) => p.by === a.id).id)).status).toBe(403);
  expect(workoutsIn(await readState(), "entrenos")[0].notes).toEqual([]);
});

async function attach(action: "save" | "edit" | "join") {
  const body = new FormData();
  body.set("data", JSON.stringify(action === "save" ? { id: "retry", type: "gym" } : {}));
  body.set("photo", new Blob([new Uint8Array(await image())], { type: "image/jpeg" }));
  return mutate(new Request("https://example.test", { method: "POST", body }), "entrenos", action, "retry");
}

test.each(["save", "edit", "join"] as const)("retry after a committed %s preserves the photo", async action => {
  const { b } = await signIn();
  if (action !== "save") await attach("save");
  if (action === "join") await startSession(b.id);
  const old = (await readState()).workouts[0]?.photos[0];
  const commit = store.updateState;
  using update = vi.spyOn(store, "updateState").mockImplementationOnce(async change => {
    await commit(change);
    return commit(change);
  });
  expect((await attach(action)).status).toBe(200);
  expect(update).toHaveBeenCalledOnce();
  const photos = (await readState()).workouts[0].photos;
  expect(photos).toHaveLength(action === "join" ? 2 : 1);
  for (const photo of photos) expect(await readPhoto("photos/" + photo.id + ".jpg")).not.toBeNull();
  if (action === "edit") expect(await readPhoto("photos/" + old.id + ".jpg")).toBeNull();
});

test.each(["stored", "rejected", "unreadable"])("checks workout upload after a failed write (%s)", async outcome => {
  await signIn();
  const error = new Error("lost answer");
  const commit = store.updateState;
  using write = vi.spyOn(storage, "writePhoto");
  using read = vi.spyOn(store, "readFreshState");
  using update = vi.spyOn(store, "updateState").mockImplementationOnce(async change => {
    if (outcome === "stored") await commit(change);
    read.mockClear();
    if (outcome === "unreadable") read.mockRejectedValueOnce(new Error("offline"));
    throw error;
  });
  await expect(attach("save")).rejects.toBe(error);
  expect(update).toHaveBeenCalledOnce();
  expect(read).toHaveBeenCalledOnce();
  const file = await readPhoto(write.mock.calls[0][0]);
  expect(file === null).toBe(outcome === "rejected");
});

test("retrying a replacement after a lost answer keeps the same one-time photo and its viewers", async () => {
  const { a, b } = await signIn();
  const jpeg = new Blob([new Uint8Array(await image())], { type: "image/jpeg" });
  await submit("save", { type: "gym" }, jpeg);
  const replace = () => submit("edit", { once: true }, jpeg);
  const { photos: [photo] } = await (await replace()).json();
  const view = () => open(new Request("https://example.test", { method: "POST" }),
    { params: Promise.resolve({ photo: photo.id }) });
  await startSession(b.id);
  expect((await view()).status).toBe(200);
  await startSession(a.id);
  const before = await readState();
  const retry = await replace();
  expect(retry.status).toBe(200);
  expect((await retry.json()).photos[0].id).toBe(photo.id);
  expect(await readState()).toEqual(before);
  await startSession(b.id);
  expect((await view()).status).toBe(403);
});

test("same-day joins check both dates while explicit attachments still work on older posts", async () => {
  const { a, b } = await signIn();
  await submit("save", { type: "gym" });
  await startSession(b.id);
  const expectedDate = "2026-01-01";
  expect((await submit("join", { expectedDate })).status).toBe(200);
  await submit("leave", {});
  await updateState(s => ({ ...s, workouts: s.workouts.map(w => ({ ...w, date: "2025-12-31" })) }));
  const photo = new Blob([new Uint8Array(await image())], { type: "image/jpeg" });
  for (const date of ["2025-12-31", expectedDate]) {
    const result = await submit("join", { expectedDate: date }, photo);
    expect(result.status).toBe(409);
    expect(await result.json()).toEqual({ error: "day_changed" });
  }
  expect((await readState()).workouts[0]).toMatchObject({ people: [a.id], photos: [], date: "2025-12-31" });
  expect((await submit("join", {}, photo)).status).toBe(200);
});

test("reusing a replacement keeps its viewers but applies intervening note, type and people edits", async () => {
  const { a, b } = await signIn();
  const jpeg = new Blob([new Uint8Array(await image())], { type: "image/jpeg" });
  await submit("save", { type: "cardio" });
  const fields = { note: "X", type: "gym", add: [b.id], once: true };
  const { photos: [photo] } = await (await submit("edit", fields, jpeg)).json();
  await startSession(b.id);
  expect((await open(new Request("https://example.test", { method: "POST" }),
    { params: Promise.resolve({ photo: photo.id }) })).status).toBe(200);
  await startSession(a.id);
  expect((await submit("edit", { note: "Y", type: "cardio", remove: [b.id] })).status).toBe(200);
  expect((await submit("edit", fields, jpeg)).status).toBe(200);
  expect((await readState()).workouts[0]).toMatchObject({
    type: "gym", notes: [{ by: a.id, text: "X" }], people: [a.id, b.id],
    photos: [{ id: photo.id, seenBy: [b.id] }],
  });
  expect((await submit("edit", { note: "Z", once: true }, jpeg)).status).toBe(200);
  expect((await readState()).workouts[0]).toMatchObject({
    notes: [{ by: a.id, text: "Z" }], photos: [{ id: photo.id, seenBy: [b.id] }],
  });
});

test("a previous picture can replace a different current picture", async () => {
  await signIn();
  await submit("save", { type: "gym" });
  const first = new Blob([new Uint8Array(await image())], { type: "image/jpeg" });
  const black = await sharp({ create: { width: 2, height: 2, channels: 3, background: "black" } }).jpeg().toBuffer();
  const second = new Blob([new Uint8Array(black)], { type: "image/jpeg" });
  const replace = async (photo: Blob) => {
    const response = await submit("edit", { once: false }, photo);
    expect(response.status).toBe(200);
    return (await readState()).workouts[0].photos[0];
  };
  const original = await replace(first);
  const changed = await replace(second);
  expect(changed.replacement).not.toBe(original.replacement);
  const restored = await replace(first);
  expect(restored.replacement).toBe(original.replacement);
  expect(restored.id).not.toBe(original.id);
  expect(restored.id).not.toBe(changed.id);
});

test("retrying the same photo join returns the saved workout without another upload", async () => {
  const { a, b } = await signIn();
  await submit("save", { type: "gym", people: [b.id] });
  await startSession(b.id);
  const data = { id: "draft", once: true, note: "One" };
  const photo = new Blob([new Uint8Array(await image())], { type: "image/jpeg" });
  using write = vi.spyOn(storage, "writePhoto");
  const saved = await (await submit("join", data, photo)).json();
  expect(saved.photos[0]).not.toHaveProperty("joinRequest");
  const before = await readState();
  const retry = await submit("join", data, photo);
  expect(retry.status).toBe(200);
  expect(await retry.json()).toEqual(saved);
  await startSession(a.id);
  const view = () => open(new Request("https://example.test", { method: "POST" }),
    { params: Promise.resolve({ photo: saved.photos[0].id }) });
  expect(await readState()).toEqual(before);
  expect((await view()).status).toBe(200);
  await startSession(b.id);
  const seen = await readState();
  expect((await submit("join", data, photo)).status).toBe(200);
  const other = await sharp({ create: { width: 2, height: 2, channels: 3, background: "black" } }).jpeg().toBuffer();
  for (const result of [
    await submit("join", { ...data, id: "second" }, photo),
    await submit("join", data, new Blob([new Uint8Array(other)], { type: "image/jpeg" })),
    await submit("join", { ...data, once: false }, photo),
  ]) {
    expect(result.status).toBe(409);
    expect(await result.json()).toEqual({ error: "already_attached" });
  }
  expect(write).toHaveBeenCalledOnce();
  expect(await readState()).toEqual(seen);
  await startSession(a.id);
  expect((await view()).status).toBe(403);
});

test("two overlapping attempts to join leave one photo file", async () => {
  const { b } = await signIn();
  await submit("save", { type: "gym" });
  await startSession(b.id);
  const photo = new Blob([new Uint8Array(await image())], { type: "image/jpeg" });
  const join = () => submit("join", { id: "draft" }, photo);
  const results = await Promise.all([join(), join()]);
  expect(results.map(r => r.status)).toEqual([200, 200]);
  const [first, second] = await Promise.all(results.map(r => r.json()));
  expect(second).toEqual(first);
  expect(first.photos).toHaveLength(1);
  expect(readdirSync(process.env.LOCAL_DATA_DIR + "/dev/photos")).toEqual([first.photos[0].id + ".jpg"]);
});

test("a stored save survives a tagged member leaving but a new save still validates tags", async () => {
  const { a, b } = await signIn();
  const data = { type: "gym", people: [b.id], note: "First" };
  const photo = new Blob([new Uint8Array(await image())], { type: "image/jpeg" });
  const saved = await (await submit("save", data, photo)).json();
  await startSession(b.id);
  expect((await submit("save", data, photo)).status).toBe(403);
  await startSession(a.id);
  const before = await updateState(s => ({ ...s, groups: s.groups.map(g => ({ ...g,
    people: g.people.map(p => p.id === b.id ? { ...p, left: true } : p),
  })) }));
  const retry = await submit("save", data, photo);
  expect(retry.status).toBe(200);
  expect(await retry.json()).toMatchObject({ id: saved.id, photos: saved.photos });
  expect(await readState()).toEqual(before);
  const body = new FormData();
  body.set("data", JSON.stringify({ ...data, id: "new" }));
  expect((await mutate(new Request("https://example.test", { method: "POST", body }), "entrenos", "save")).status).toBe(400);
});

test.each(["Joined", ""])("a photo-free join with the same note survives midnight (%s)", async note => {
  const { b } = await signIn();
  await submit("save", { type: "gym" });
  await startSession(b.id);
  const data = { expectedDate: "2026-01-01", note };
  const saved = await (await submit("join", data)).json();
  const before = await readState();
  vi.mocked(today).mockResolvedValueOnce("2026-01-02");
  const retry = await submit("join", data);
  expect(retry.status).toBe(200);
  expect(await retry.json()).toEqual(saved);
  vi.mocked(today).mockResolvedValueOnce("2026-01-02");
  expect((await submit("join", { ...data, note: "Changed" })).status).toBe(409);
  vi.mocked(today).mockResolvedValueOnce("2026-01-02");
  const photo = new Blob([new Uint8Array(await image())], { type: "image/jpeg" });
  expect((await submit("join", data, photo)).status).toBe(409);
  expect(await readState()).toEqual(before);
});

test.each([true, false])("replays reveal nothing to former members or outsiders (left %s)", async left => {
  const { a } = await signIn();
  const data = { type: "gym", note: "Private" };
  await submit("save", data);
  await updateState(s => ({ ...s, groups: s.groups.map(g => ({ ...g,
    people: g.people.flatMap(p => p.id !== a.id ? [p] : left ? [{ ...p, left: true }] : []),
  })) }));
  for (const action of ["save", "join"] as const) {
    const result = await submit(action, data);
    expect(result.status).toBe(403);
    expect(await result.json()).toEqual({ error: left ? "left_group" : "forbidden" });
  }
});

test("a repeat is not answered with a workout the group can no longer see", async () => {
  await signIn();
  const data = { type: "gym" };
  const photo = new Blob([new Uint8Array(await image())], { type: "image/jpeg" });
  await submit("save", data, photo);
  await updateState(s => ({ ...s, workouts: s.workouts.map(w => ({ ...w, shares: [] })) }));
  for (const action of ["save", "join"] as const) {
    const response = await submit(action, data, action === "save" ? photo : undefined);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "unavailable" });
  }
});
