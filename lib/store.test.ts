import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { get, put } from "@vercel/blob";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Workout } from "./data";

vi.mock("@vercel/blob", async (original) => ({
  ...(await original<typeof import("@vercel/blob")>()),
  get: vi.fn(async () => null),
  put: vi.fn(),
}));

const workout: Workout = {
  id: "00000000-0000-4000-8000-000000000000",
  person: "nemo",
  type: "natacion",
  date: "2027-01-01",
  createdAt: "2027-01-01T12:00:00.000Z",
};

let folder: string;
let file: string;

async function loadStore(nodeEnv: string) {
  vi.stubEnv("NODE_ENV", nodeEnv);
  vi.stubEnv("LOCAL_DATA_FILE", file);
  vi.resetModules();
  return import("./store");
}

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "entrenos-"));
  file = join(folder, "nested", "entrenos.json");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  rmSync(folder, { recursive: true });
});

test("keeps workouts in the local file", async () => {
  const store = await loadStore("development");
  expect(await store.listWorkouts()).toEqual([]);
  await store.updateWorkouts((all) => [...all, workout]);
  expect(await store.listWorkouts()).toEqual([workout]);
  expect(get).not.toHaveBeenCalled();
  expect(put).not.toHaveBeenCalled();
});

test("keeps every workout logged at the same time", async () => {
  const store = await loadStore("development");
  await Promise.all(
    Array.from({ length: 20 }, (_, i) =>
      store.updateWorkouts((all) => [...all, { ...workout, id: String(i) }]),
    ),
  );
  expect(await store.listWorkouts()).toHaveLength(20);
});

test("does not write when nothing changes", async () => {
  const store = await loadStore("development");
  await store.updateWorkouts((all) => [...all, workout]);
  utimesSync(file, 1, 1);
  await store.updateWorkouts((all) => all);
  expect(statSync(file).mtimeMs).toBe(1000);
});

test("ignores the local file in production", async () => {
  const local = JSON.stringify([workout]);
  mkdirSync(dirname(file));
  writeFileSync(file, local);
  const store = await loadStore("production");
  expect(await store.listWorkouts()).toEqual([]);
  await store.updateWorkouts((all) => [...all, { ...workout, id: "new" }]);
  expect(put).toHaveBeenCalledOnce();
  expect(readFileSync(file, "utf8")).toBe(local);
});
