import "@/lib/testing/cookies";
import * as stateStore from "@/lib/state";
import * as storage from "@/lib/storage";
import { groupTypePhoto } from "@/lib/domain/groups";
import { undoGroup } from "./actions";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import sharp from "sharp";
import { beforeEach, expect, test, vi } from "vitest";
import { startSession } from "@/lib/session";
import { readState, updateState } from "@/lib/state";
import { GET } from "@/app/api/groups/[group]/route";
import { changeType } from "./type-action";

vi.mock("next/server", () => ({ after: vi.fn() }));

beforeEach(() => {
  const dir = mkdtempSync(tmpdir() + "/types-");
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("LOCAL_DATA_DIR", dir);
  vi.stubEnv("SESSION_SECRET", crypto.randomUUID());
  return () => {
    rmSync(dir, { recursive: true });
    vi.unstubAllEnvs();
  };
});

test("only admins can upload, only current members can read and replacements invalidate old URLs", async () => {
  const { people: [a, b] } = await updateState(state => ({
    ...state, people: state.people.map(person => ({ ...person, email: person.id, name: person.id })),
    groups: state.groups.map(group => ({ ...group, admins: [state.people[0].id] })),
  }));
  const upload = new FormData();
  const bytes = await sharp({ create: { width: 2, height: 2, channels: 3, background: "white" } }).jpeg().toBuffer();
  upload.set("photo", new Blob([new Uint8Array(bytes)], { type: "image/jpeg" }));
  const save = (originalPhoto: string | null = null) => changeType("entrenos", { action: "save", id: "gym", originalPhoto }, upload);
  const read = (id: string) => GET(new Request("https://example.test" + groupTypePhoto("entrenos", id)),
    { params: Promise.resolve({ group: "entrenos" }) });
  await startSession(b.id);
  expect((await save()).error).toBe("forbidden");
  await startSession(a.id);
  expect((await save()).id).toBe("gym");
  const saved = await readState();
  const id = saved.groups[0].types[0].photo!;
  expect(await save()).toEqual({ id: "gym" });
  expect(await readState()).toEqual(saved);
  await updateState(s => ({ ...s, groups: s.groups.map(g => ({ ...g, admins: [a.id, b.id] })) }));
  await startSession(b.id);
  expect((await read(id)).headers.get("content-type")).toBe("image/jpeg");
  expect((await save()).error).toBe("conflict");
  await updateState(s => ({ ...s, groups: s.groups.map(group => ({ ...group,
    admins: [a.id], people: group.people.map(person => person.id === b.id ? { ...person, left: true } : person),
  })) }));
  expect((await read(id)).status).toBe(403);
  await startSession(a.id);
  expect((await read(id)).status).toBe(200);
  expect((await save(id)).id).toBe("gym");
  expect((await read(id)).status).toBe(403);
});

test.each([true, false])("ambiguous upload failure reconciles committed=%s", async committed => {
  const { people: [a] } = await updateState(state => ({
    ...state, people: state.people.map(person => ({ ...person, email: person.id, name: person.id })),
    groups: state.groups.map(group => ({ ...group, admins: [state.people[0].id] })),
  }));
  await startSession(a.id);
  const upload = new FormData();
  const bytes = await sharp({ create: { width: 2, height: 2, channels: 3, background: "white" } }).jpeg().toBuffer();
  upload.set("photo", new Blob([new Uint8Array(bytes)], { type: "image/jpeg" }));
  const update = stateStore.updateState;
  const remove = vi.spyOn(storage, "deletePhoto");
  vi.spyOn(stateStore, "updateState").mockImplementationOnce(async change => {
    if (committed) await update(change);
    throw new Error("storage");
  });
  try {
    await changeType("entrenos", { action: "save", id: "gym" }, upload);
    expect(remove).toHaveBeenCalledTimes(committed ? 0 : 1);
  } finally {
    vi.restoreAllMocks();
  }
});

test("undo removes an unused new type but preserves one already logged", async () => {
  const { people: [a] } = await updateState(state => ({
    ...state, people: state.people.map(person => ({ ...person, email: person.id, name: person.id })),
    groups: state.groups.map(group => ({ ...group, admins: [state.people[0].id] })),
  }));
  await startSession(a.id);
  const add = () => changeType("entrenos", { action: "save", name: "Climb" });
  expect(await undoGroup((await add()).undo!)).toBe("entrenos");
  const result = await add();
  await updateState(state => ({ ...state, workouts: [...state.workouts, {
    id: "w", createdAt: "now", date: "2026-01-01", type: result.id!, createdBy: a.id, people: [a.id],
    photos: [], notes: [], shares: [{ by: a.id, group: "entrenos" }],
  }] }));
  expect(await undoGroup(result.undo!)).toBeNull();
});

test("invalid type action payloads return an error", async () => {
  const { people: [a] } = await updateState(state => ({
    ...state, people: state.people.map(person => ({ ...person, email: person.id, name: person.id })),
    groups: state.groups.map(group => ({ ...group, admins: [state.people[0].id] })),
  }));
  await startSession(a.id);
  expect(await changeType("entrenos", JSON.parse("null"))).toEqual({ error: "invalid" });
});

test("only the original admin can retry adding or renaming a type without a picture", async () => {
  const { people: [a, b] } = await updateState(state => ({
    ...state, people: state.people.map(person => ({ ...person, email: person.id, name: person.id })),
    groups: state.groups.map(group => ({ ...group, admins: state.people.slice(0, 2).map(p => p.id) })),
  }));
  await startSession(a.id);
  const add = (requestId = "first") => changeType("entrenos", { action: "save", name: "Climb", requestId });
  const { id } = await add();
  expect(id).toBeTruthy();
  const added = await readState();
  expect(await add()).toEqual({ id });
  expect(await add("second")).toEqual({ error: "duplicateType" });
  await startSession(b.id);
  expect(await add()).toEqual({ error: "duplicateType" });
  expect(await readState()).toEqual(added);
  const rename = () => changeType("entrenos", { action: "save", id, originalName: "Climb", name: "Boulder" });
  expect((await rename()).id).toBe(id);
  const renamed = await readState();
  expect(await rename()).toEqual({ id });
  await startSession(a.id);
  expect(await rename()).toEqual({ error: "conflict" });
  expect(await readState()).toEqual(renamed);
});

test("adding a hidden type again reports the duplicate instead of a successful retry", async () => {
  const { people: [a] } = await updateState(state => ({
    ...state, people: state.people.map(person => ({ ...person, email: person.id, name: person.id })),
    groups: state.groups.map(group => ({ ...group, admins: [state.people[0].id] })),
  }));
  await startSession(a.id);
  const add = () => changeType("entrenos", { action: "save", name: "Yoga" });
  const { id } = await add();
  expect((await changeType("entrenos", { action: "hide", id: id! })).id).toBe(id);
  expect(await add()).toEqual({ error: "duplicateType" });
  const yoga = (await readState()).groups[0].types.filter(type => type.name === "Yoga");
  expect(yoga).toMatchObject([{ id, shown: false }]);
});
