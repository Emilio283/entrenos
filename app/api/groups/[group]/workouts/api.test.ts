import "@/lib/testing/cookies";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import sharp from "sharp";
import { beforeEach, expect, test, vi } from "vitest";
import { startSession } from "@/lib/session";
import { updateState, readState } from "@/lib/state";
import { readPhoto } from "@/lib/storage";
import { mutate } from "./mutate";

vi.mock("@/lib/today", () => ({ today: async () => "2026-01-01" }));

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
    ...s, people: s.people.map(p => ({ ...p, email: p.id })),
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
  expect((await submit("save", "rowing", "new")).status).toBe(400);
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

function submit(action: Parameters<typeof mutate>[2], data: object, photo?: Blob | null) {
  const body = new FormData();
  body.set("data", JSON.stringify(data));
  if (photo !== undefined) body.set("photo", photo ?? "");
  return mutate(new Request("https://example.test", { method: "POST", body }), "entrenos", action, "shared");
}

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
