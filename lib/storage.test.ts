import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fakeGoogle } from "./testing/google-storage";

const blobs = new Map<string, { body: string; etag: string }>();
vi.mock("@vercel/oidc", () => ({ getVercelOidcToken: async () => "vercel" }));
vi.mock("@vercel/blob", async original => {
  const library = await original<typeof import("@vercel/blob")>();
  return {
    ...library,
    get: vi.fn(async (path: string) => {
      const file = blobs.get(path);
      return file ? { statusCode: 200, stream: new Response(file.body).body, blob: { etag: "W/" + file.etag } } : null;
    }),
    list: vi.fn(async () => ({ hasMore: false, blobs: Array.from(blobs, ([pathname, { body }]) => ({ pathname, size: body.length }))
      .filter(blob => blob.pathname.startsWith("photos/")) })),
    put: vi.fn(async (path: string, body: string | ArrayBuffer, options: { allowOverwrite?: boolean; ifMatch?: string }) => {
      const file = blobs.get(path);
      if (file && !options.allowOverwrite) throw new library.BlobError("Already exists");
      if (options.ifMatch && options.ifMatch !== file?.etag) throw new library.BlobPreconditionFailedError();
      blobs.set(path, { body: await new Response(body).text(), etag: JSON.stringify(crypto.randomUUID()) });
    }),
  };
});

type Data = { names: string[] };
const before: Data = { names: ["old", "used"] };
let google: ReturnType<typeof fakeGoogle>;
let { deletePhoto, readDocument, readPhoto, updateDocument, writePhoto }: typeof import("./storage") = {} as never;
let { cancelMove, comparePhotos, copyPhotos, moveBack, stayWithGoogle }: typeof import("./storage-move") = {} as never;
const read = () => readDocument<Data | null>("state.json", null);
const add = (name: string) => updateDocument<Data>("state.json", async () => ({ names: [] }), s => ({ names: [...s.names, name] }));
const old = (path: string, body: string) => blobs.set(path, { body, etag: JSON.stringify(crypto.randomUUID()) });
const text = async (path: string) => new Response(await readPhoto(path)).text();
const bytes = (value: string) => new TextEncoder().encode(value).buffer as ArrayBuffer;

beforeEach(async () => {
  vi.resetModules();
  ({ deletePhoto, readDocument, readPhoto, updateDocument, writePhoto } = await import("./storage"));
  ({ cancelMove, comparePhotos, copyPhotos, moveBack, stayWithGoogle } = await import("./storage-move"));
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.spyOn(globalThis, "setTimeout").mockImplementation(((run: () => void) => setImmediate(run)) as never);
  google = fakeGoogle();
  blobs.clear();
  old("state.json", JSON.stringify(before));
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

test("the first save moves everything and seals Blob", async () => {
  expect(await read()).toEqual(before);
  expect(google.files.size).toBe(0);
  expect(await add("new")).toEqual({ names: ["old", "used", "new"] });
  expect(await read()).toEqual({ names: ["old", "used", "new"] });
  expect(JSON.parse(blobs.get("state.json")!.body)).toEqual({ moved: expect.any(String), imported: expect.any(String), state: before });
  expect([...google.files.keys()].sort()).toEqual(["moved.txt", "state.json"]);
  expect(google.kept.filter(path => !path.startsWith("test-"))).toEqual(["state.json"]);
});

test("a save by the old version during the move is taken along", async () => {
  const { put } = await import("@vercel/blob");
  const seal = vi.mocked(put).getMockImplementation()!;
  vi.mocked(put).mockImplementationOnce(async (...options) => {
    old("state.json", JSON.stringify({ names: ["old", "used", "late"] }));
    return seal(...options);
  });
  expect(await add("new")).toEqual({ names: ["old", "used", "late", "new"] });
});

test("Blob stays as it is when Google cannot store", async () => {
  google.faults.push({ method: "PUT", path: "test-", status: 403 });
  await expect(add("new")).rejects.toThrow("403");
  expect(JSON.parse(blobs.get("state.json")!.body)).toEqual(before);
  expect(await read()).toEqual(before);
});

test("a failed Google sign-in is named and nothing is saved anywhere", async () => {
  google.signIn = false;
  await expect(readDocument("state.json", null)).rejects.toThrow("Google sign-in failed: 400 {\"error\":\"invalid_grant\"}");
  await expect(updateDocument<Data>("state.json", async () => before, s => ({ ...s }))).rejects.toThrow("Google sign-in failed");
  expect(JSON.parse(blobs.get("state.json")!.body)).toEqual(before);
  expect(google.files.size).toBe(0);
});

test("the move ends whenever Google is back, however long it was away after the seal", async () => {
  google.faults.push({ method: "PUT", path: "state.json", status: 403 });
  await expect(add("lost")).rejects.toThrow("403");
  expect(JSON.parse(blobs.get("state.json")!.body).state).toEqual(before);
  google.down = true;
  await expect(read()).rejects.toThrow("503");
  await expect(add("lost")).rejects.toThrow("503");
  google.down = false;
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 11 * 60 * 1000);
  expect(await read()).toEqual(before);
  expect(await add("new")).toEqual({ names: ["old", "used", "new"] });
});

test("only a file that is really not there falls back to Blob", async () => {
  google.bucket = false;
  await expect(read()).rejects.toThrow("404");
  await expect(readPhoto("photos/a.jpg")).rejects.toThrow("404");
  google.bucket = true;
  google.faults.push({ method: "GET", path: "state.json", status: 403 });
  await expect(read()).rejects.toThrow("403");
  blobs.clear();
  await expect(read()).rejects.toThrow("State is missing");
  await expect(add("new")).rejects.toThrow("State is missing");
});

test("a state lost after the move is an error, never the old data", async () => {
  await add("new");
  google.files.delete("state.json");
  await expect(read()).rejects.toThrow("missing after the move");
  await expect(add("again")).rejects.toThrow("missing after the move");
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

test("a save that was not stored is tried again, a refused one is an error", async () => {
  await add("first");
  google.faults.push({ method: "PUT", path: "state.json" }, { method: "PUT", path: "state.json", status: 429 });
  expect((await add("second")).names.slice(-2)).toEqual(["first", "second"]);
  google.faults.push({ method: "PUT", path: "state.json", status: 403 });
  await expect(add("third")).rejects.toThrow("403");
});

test("photos are stored once, found in both places and deleted for good", async () => {
  google.faults.push({ method: "PUT", path: "photos/", stored: true });
  await writePhoto("photos/a.jpg", bytes("new"));
  expect(await text("photos/a.jpg")).toBe("new");
  old("photos/b.jpg", "before");
  expect(await text("photos/b.jpg")).toBe("before");
  expect(await readPhoto("photos/c.jpg")).toBeNull();
  await deletePhoto("photos/a.jpg");
  await deletePhoto("photos/a.jpg");
  expect(google.files.has("photos/a.jpg")).toBe(false);
  expect(google.kept).toEqual([]);
});

test("the copy takes the photos in use, with their size, and can run again", async () => {
  old("photos/used.jpg", "picture");
  old("photos/deleted.jpg", "gone");
  await add("new");
  expect(await comparePhotos()).toMatchObject({ moved: true, wanted: 1, unused: 1, missing: ["photos/used.jpg"] });
  await copyPhotos();
  await copyPhotos();
  expect(await comparePhotos()).toMatchObject({ wanted: 1, missing: [], different: 0 });
  expect(google.files.has("photos/deleted.jpg")).toBe(false);
  expect(blobs.get("photos/used.jpg")!.body).toBe("picture");
});

test("the way back gives Blob everything and stops this version", async () => {
  await add("new");
  await writePhoto("photos/a.jpg", bytes("new"));
  await moveBack();
  expect(JSON.parse(blobs.get("state.json")!.body)).toEqual({ names: ["old", "used", "new"] });
  expect(blobs.get("photos/a.jpg")!.body).toBe("new");
  await expect(add("late")).rejects.toThrow("moved back");
  await expect(read()).rejects.toThrow("moved back");
});

test("after a way back that Blob refuses, the app can go on with Google or try again", async () => {
  await add("new");
  const { put } = await import("@vercel/blob");
  vi.mocked(put).mockRejectedValueOnce(new Error("closed"));
  await expect(moveBack()).rejects.toThrow("closed");
  await expect(read()).rejects.toThrow("moved back");
  expect(await comparePhotos()).toMatchObject({ moved: true, back: true });
  await stayWithGoogle();
  expect((await add("still")).names).toEqual(["old", "used", "new", "still"]);
  await moveBack();
  expect(JSON.parse(blobs.get("state.json")!.body).names).toEqual(["old", "used", "new", "still"]);
  await expect(stayWithGoogle()).rejects.toThrow("Blob is open again");
});

test("a move that Google keeps refusing can be cancelled, but never once Google has data", async () => {
  google.faults.push({ method: "PUT", path: "state.json", status: 403 });
  await expect(add("lost")).rejects.toThrow("403");
  google.signIn = false;
  const late = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 2 * 60 * 60 * 1000);
  await expect(cancelMove()).rejects.toThrow("more than an hour ago");
  late.mockRestore();
  await cancelMove();
  expect(JSON.parse(blobs.get("state.json")!.body)).toEqual(before);
  google.signIn = true;
  await add("new");
  await expect(cancelMove()).rejects.toThrow("Google has the data");
  google.signIn = false;
  await expect(cancelMove()).rejects.toThrow("perhaps newer");
  expect(JSON.parse(blobs.get("state.json")!.body).moved).toBeTruthy();
});

test("a photo deleted after the copy does not come back from Blob", async () => {
  old("photos/used.jpg", "picture");
  await add("new");
  await copyPhotos();
  await deletePhoto("photos/used.jpg");
  expect(await readPhoto("photos/used.jpg")).toBeNull();
});

test("nothing newer is saved in Google until Blob says that it is out of date", async () => {
  const { put } = await import("@vercel/blob");
  const real = vi.mocked(put).getMockImplementation()!;
  vi.mocked(put).mockImplementation(async (...call) => {
    if (String(call[1]).includes('"imported"')) throw new Error("closed");
    return real(...call);
  });
  await expect(add("new")).rejects.toThrow("closed");
  expect(await read()).toEqual(before);
  vi.mocked(put).mockImplementation(real);
  expect((await add("new")).names).toEqual(["old", "used", "new"]);
});
