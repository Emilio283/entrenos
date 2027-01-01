import { existsSync, mkdirSync, mkdtempSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { get, put } from "@vercel/blob";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { readState, updateState } from "./state";
import { deletePhoto, readPhoto, writePhoto } from "./storage";

const blobs = new Map<string, { json: string; etag: string }>();
const conflicts: string[] = [];

vi.mock("@vercel/blob", async (original) => {
  const library = await original<typeof import("@vercel/blob")>();
  return {
    ...library,
    get: vi.fn(async (path: string) => {
      const file = blobs.get(path);
      return file && {
        statusCode: 200,
        stream: new Response(file.json).body,
        blob: { etag: file.etag },
      };
    }),
    put: vi.fn(async (
      path: string,
      json: string,
      options: { allowOverwrite: boolean; ifMatch?: string },
    ) => {
      const file = blobs.get(path);
      if (file && !options.allowOverwrite) {
        conflicts.push("create");
        throw new library.BlobError("Already exists");
      }
      if (options.ifMatch && options.ifMatch !== file?.etag) {
        conflicts.push("stale");
        throw new library.BlobPreconditionFailedError();
      }
      blobs.set(path, { json, etag: crypto.randomUUID() });
    }),
  };
});

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "entrenos-"));
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("LOCAL_DATA_DIR", folder);
  vi.stubEnv("VERCEL_ENV", "development");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  blobs.clear();
  conflicts.length = 0;
  rmSync(folder, { recursive: true });
});

test("legacy data stays byte-identical through conversion and first write", async () => {
  const file = join(folder, "dev", "state.json");
  const legacy = join(folder, "dev", "entrenos.json");
  const old = ["1", "2", "3"].map((id) => ({
    id,
    person: "nemo",
    date: "2026-12-12",
    type: "gym",
    createdAt: "2026-12-12T12:00:00Z",
  }));
  const bytes = ` ${JSON.stringify(old)}\n`;
  mkdirSync(join(folder, "dev"));
  writeFileSync(legacy, bytes);
  const state = await readState();
  expect(state.workouts[0]).toMatchObject({
    people: ["nemo"],
    createdBy: "nemo",
    photos: [],
    notes: [],
    shares: [{ group: "entrenos", by: "nemo" }],
  });
  expect(state.groups[0].people).toHaveLength(4);
  expect(state.groups[0].types.map((type) => type.id)).toEqual([
    "gym", "calistenia", "natacion", "kickboxing", "cardio", "escalada", "otro",
  ]);
  expect(state.people).toHaveLength(4);
  for (const person of state.people) {
    expect(state.groups[0].people.find((member) => member.id === person.id))
      .toEqual({ id: person.id, name: expect.any(String) });
    expect(person).toMatchObject({ language: null, theme: null, messages: {} });
    expect(person.photo).toBe(`/fotos/${person.id}.jpg`);
  }
  await updateState((state) => state);
  expect(existsSync(file)).toBe(false);
  await updateState((current) => ({
    ...current,
    workouts: [...current.workouts, { ...current.workouts[0], id: "new" }],
  }));
  const ids = (await readState()).workouts.map((workout) => workout.id);
  expect(ids).toEqual(["1", "2", "3", "new"]);
  expect(readFileSync(legacy, "utf8")).toBe(bytes);
  expect(get).not.toHaveBeenCalled();
});

test("concurrent changes survive even on first write", async () => {
  const changes = Array.from({ length: 20 }, (_, index) =>
    updateState((state) => ({
      ...state,
      groups: [...state.groups, { ...state.groups[0], id: String(index) }],
    })),
  );
  await Promise.all(changes);
  expect((await readState()).groups).toHaveLength(21);
});

test("stores and removes private photos locally", async () => {
  const path = "photos/example.jpg";
  await writePhoto(path, new Uint8Array([1, 2]).buffer);
  expect(await new Response(await readPhoto(path)).bytes()).toEqual(new Uint8Array([1, 2]));
  await deletePhoto(path);
  expect(await readPhoto(path)).toBeNull();
});

test("production builds ignore the local directory", async () => {
  vi.stubEnv("NODE_ENV", "production");
  await updateState((s) => ({ ...s }));
  expect(put).toHaveBeenCalledWith(
    "dev/state.json",
    expect.any(String),
    expect.objectContaining({ allowOverwrite: false }),
  );
  expect(existsSync(join(folder, "dev"))).toBe(false);
});

test("Blob retries concurrent creates and stale updates", async () => {
  vi.stubEnv("LOCAL_DATA_DIR", "");
  for (const prefix of ["first", "second"]) {
    await Promise.all(["a", "b"].map((suffix) =>
      updateState((state) => ({
        ...state,
        groups: [...state.groups, { ...state.groups[0], id: prefix + suffix }],
      })),
    ));
  }
  expect(conflicts).toEqual(["create", "stale"]);
  expect((await readState()).groups.map((group) => group.id).sort()).toEqual([
    "entrenos", "firsta", "firstb", "seconda", "secondb",
  ]);
});

test("production reads legacy data only as fallback and writes only state", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VERCEL_ENV", "production");
  await updateState((state) => ({ ...state }));
  expect(vi.mocked(get).mock.calls.slice(0, 2).map(([path]) => path))
    .toEqual(["state.json", "entrenos.json"]);
  await updateState((state) => ({ ...state }));
  expect(vi.mocked(put).mock.calls.map(([path]) => path)).toEqual(["state.json", "state.json"]);
  expect([...blobs.keys()]).toEqual(["state.json"]);
});
