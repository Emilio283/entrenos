import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { deletePhoto, readDocument, readPhoto, updateDocument, writePhoto } from "./storage";
import { fakeGoogle } from "./testing/google-storage";

vi.mock("@vercel/oidc", () => ({ getVercelOidcToken: async () => "vercel" }));

type Data = { names: string[] };
const before: Data = { names: ["old", "used"] };
let google: ReturnType<typeof fakeGoogle>;
const read = () => readDocument<Data | null>("state.json", null);
const add = (name: string) => updateDocument<Data>("state.json", async () => ({ names: [] }), s => ({ names: [...s.names, name] }));
const text = async (path: string) => new Response(await readPhoto(path)).text();
const bytes = (value: string) => new TextEncoder().encode(value).buffer as ArrayBuffer;

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.spyOn(globalThis, "setTimeout").mockImplementation(((run: () => void) => setImmediate(run)) as never);
  google = fakeGoogle();
  google.files.set("state.json", { body: new Uint8Array(bytes(JSON.stringify(before))), generation: "1", headers: {} });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test("only production reaches the live data", async () => {
  vi.stubEnv("VERCEL_ENV", "preview");
  await expect(read()).rejects.toThrow("LOCAL_DATA_DIR");
  await expect(writePhoto("photos/a.jpg", bytes("a"))).rejects.toThrow("LOCAL_DATA_DIR");
  const folder = mkdtempSync(join(tmpdir(), "storage-"));
  vi.stubEnv("LOCAL_DATA_DIR", folder);
  await expect(read()).rejects.toThrow("LOCAL_DATA_DIR");
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("VERCEL_ENV", "production");
  expect(await add("local")).toEqual({ names: ["local"] });
  rmSync(folder, { recursive: true });
  expect(google.calls).toEqual([]);
});

test("a failed Google sign-in is named and nothing is saved anywhere", async () => {
  google.signIn = false;
  await expect(readDocument("state.json", null)).rejects.toThrow("Google sign-in failed: 400 {\"error\":\"invalid_grant\"}");
  await expect(updateDocument<Data>("state.json", async () => before, s => ({ ...s }))).rejects.toThrow("Google sign-in failed");
  google.signIn = true;
  expect(await read()).toEqual(before);
});

test("a refused or missing state is an error, never an empty app", async () => {
  google.bucket = false;
  await expect(read()).rejects.toThrow("404");
  await expect(readPhoto("photos/a.jpg")).rejects.toThrow("404");
  google.bucket = true;
  google.faults.push({ method: "GET", path: "state.json", status: 403 });
  await expect(read()).rejects.toThrow("403");
  google.files.delete("state.json");
  await expect(read()).rejects.toThrow("State is missing");
  await expect(add("new")).rejects.toThrow("State is missing");
  expect(google.files.size).toBe(0);
});

test("people saving at once lose nothing, also in the first second", async () => {
  google.delay = 3;
  const names = Array.from({ length: 8 }, (_, i) => "p" + i);
  await Promise.all(names.map(add));
  const saved = (await read())!.names;
  expect(saved.slice(0, 2)).toEqual(before.names);
  expect(saved.slice(2).sort()).toEqual(names);
});

test.each([undefined, 503, 429])("a stored save whose answer is lost (%s) runs once", async status => {
  await add("first");
  google.faults.push({ method: "PUT", path: "state.json", stored: true, status });
  const change = vi.fn((s: Data) => ({ names: [...s.names, "once"] }));
  expect((await updateDocument<Data>("state.json", async () => before, change)).names.filter(n => n === "once")).toHaveLength(1);
  expect(change).toHaveBeenCalledTimes(1);
  expect((await read())!.names).toEqual(["old", "used", "first", "once"]);
});

test("a stored save whose answer is lost runs once, also when somebody saves in between", async () => {
  google.faults.push({ method: "PUT", path: "state.json", stored: true });
  const change = vi.fn((s: Data) => ({ names: [...s.names, "once"] }));
  const fetch = globalThis.fetch;
  let other = false;
  vi.stubGlobal("fetch", async (...call: Parameters<typeof fetch>) => {
    try {
      return await fetch(...call);
    } catch (error) {
      if (!other) {
        other = true;
        await add("other");
      }
      throw error;
    }
  });
  await updateDocument<Data>("state.json", async () => before, change);
  expect(change).toHaveBeenCalledTimes(1);
  expect((await read())!.names).toEqual(["old", "used", "once", "other"]);
});

test("a save that was not stored is tried again, a refused one is an error", async () => {
  await add("first");
  google.faults.push({ method: "PUT", path: "state.json" }, { method: "PUT", path: "state.json", status: 429 });
  expect((await add("second")).names.slice(-2)).toEqual(["first", "second"]);
  google.faults.push({ method: "PUT", path: "state.json", status: 403 });
  await expect(add("third")).rejects.toThrow("403");
});

test("photos are stored once and deleted for good", async () => {
  google.faults.push({ method: "PUT", path: "photos/", stored: true });
  await writePhoto("photos/a.jpg", bytes("new"));
  expect(await text("photos/a.jpg")).toBe("new");
  expect(await readPhoto("photos/c.jpg")).toBeNull();
  await deletePhoto("photos/a.jpg");
  await deletePhoto("photos/a.jpg");
  expect(google.files.has("photos/a.jpg")).toBe(false);
  expect(google.kept).toEqual([]);
});
