import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, vi } from "vitest";
import { fixtures } from "./sample-fixtures.mjs";

const today = "2026-11-28";
const count = (state, id) => state.workouts.filter(w => w.people.includes(id) &&
  w.shares.some(s => s.group === "entrenos")).length;

test("desktop matches the November calendar and viewer", () => {
  const { state, files } = fixtures("desktop");
  const { people, groups, workouts, responses } = state;
  expect(groups).toHaveLength(3);
  expect(people.map(p => count(state, p.id))).toEqual([176, 161, 137, 122]);
  expect(workouts).toHaveLength(594);
  expect(workouts.filter(w => w.date.startsWith("2026-11"))).toHaveLength(44);
  expect(workouts.filter(w => w.date === today).map(w => w.type)).toEqual(["escalada", "natacion"]);
  expect(files.size).toBe(595);
  expect(workouts.flatMap(w => w.photos).filter(p => p.once).map(p => p.seenBy.length).sort()).toEqual([0,1,2]);
  expect(responses.find(r => r.workout === workouts.at(-1).id)).toMatchObject({
    comments: [{}, {}, {}], reactions: [{}, {}],
  });
  expect(fixtures("desktop")).toEqual({ state, files });
});

test("stress and empty groups have predictable sizes", () => {
  const { state, files } = fixtures("stress");
  const day = state.workouts.filter(w => w.date === today);
  expect(day).toHaveLength(12);
  expect(files.size).toBe(300);
  expect(day.some(w => w.photos.length > 1)).toBe(true);
  expect(day.some(w => !w.photos.length)).toBe(true);
  expect(fixtures("empty").state.workouts).toEqual([]);
  for (const n of [1, 4, 5, 8, 12, 30]) {
    const sample = fixtures(String(n)).state;
    expect(sample.groups[0].people).toHaveLength(n);
    expect(sample.people).toHaveLength(n);
  }
});

test("every sample has valid memberships, photos, times and comment authors", () => {
  for (const key of ["desktop", "camera-and-entry", "phone-gallery", "share-and-profile",
    "whatsapp-and-done", "groups", "workout-types", "text", "person", "brand", "stress", "empty", "1", "30"]) {
    const { state, files } = fixtures(key);
    const ids = new Set(state.people.map(p => p.id));
    const posts = new Map(state.workouts.map(w => [w.id, w]));
    expect(posts.size).toBe(state.workouts.length);
    expect(state.groups.every(g => g.people.every(p => ids.has(p.id)) &&
      g.admins.every(id => g.people.some(p => p.id === id)))).toBe(true);
    expect(state.workouts.every(w => w.date <= today && Number.isFinite(Date.parse(w.createdAt)) &&
      w.people.includes(w.createdBy) && w.people.every(id => ids.has(id)) &&
      w.photos.every(p => files.has(p.id) && w.people.includes(p.by)) &&
      w.notes.every(n => w.people.includes(n.by)))).toBe(true);
    expect(state.responses.every(r => posts.get(r.workout).shares.some(s => s.group === r.group) &&
      [...r.comments, ...r.reactions].every(e => ids.has(e.by)))).toBe(true);
  }
});

test("reference screens start on the expected groups and post", () => {
  const counts = key => {
    const { state } = fixtures(key);
    return state.groups.map(g => state.workouts.filter(w => w.people.includes("sample-0") &&
      w.shares.some(s => s.group === g.id)).length);
  };
  expect(counts("camera-and-entry")).toEqual([176, 11]);
  expect(counts("person")).toEqual([48, 21]);
  expect(counts("share-and-profile")).toEqual([175, 50, 83, 33, 62]);
  expect(counts("whatsapp-and-done")).toEqual([176]);
  expect(fixtures("whatsapp-and-done").state.workouts.at(-1)).toMatchObject({
    date: today, people: ["sample-0", "sample-3"], type: "escalada",
  });
  expect(fixtures("phone-gallery", "12").state.groups).toHaveLength(2);
  expect(fixtures("groups").state.groups[0].types[5].name).toBe("Vela");
  expect(fixtures("text").state.workouts[0].notes[0].text).toBe("Volví a levantar lo de antes 💪");
});

test("the command writes where the app reads", async () => {
  const folder = mkdtempSync(join(tmpdir(), "sample-"));
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("LOCAL_DATA_DIR", folder);
  try {
    execFileSync(process.execPath, [fileURLToPath(new URL("./sample-data.mjs", import.meta.url)), "4"]);
    const { readDocument, readPhoto } = await import("../lib/storage");
    const state = await readDocument("state.json", null);
    expect(state.groups[0].people).toHaveLength(4);
    const photo = state.workouts.flatMap(workout => workout.photos)[0];
    expect(await readPhoto(`photos/${photo.id}.jpg`)).not.toBeNull();
  } finally {
    vi.unstubAllEnvs();
    rmSync(folder, { recursive: true });
  }
});
