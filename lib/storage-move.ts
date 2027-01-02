import "server-only";
import { BlobPreconditionFailedError, get, list, put } from "@vercel/blob";
import { createObject, deleteObject, listPhotos, readObject, replaceObject } from "./google-storage";

// Temporary, for the move from Vercel Blob. Remove it with app/api/storage once the copy is checked.
// The first save marks Blob's state as moved, so that an older deployment fails instead of saving there.
type Moved = { moved: string; state: unknown };
// Exists in Google once the state was imported. From then on a missing state is a loss to repair by hand.
// To allow the import again, delete this file in the bucket.
const marker = "moved.txt";
const now = () => new Date().toISOString();
const encode = (value: unknown) => JSON.stringify(value);

async function readBlob(key: string) {
  const result = await get(key, { access: "private", useCache: false });
  if (result && result.statusCode !== 200) throw new Error("Unexpected Blob response");
  return result && { bytes: await new Response(result.stream).arrayBuffer(), etag: result.blob.etag.replace(/^W\//, "") };
}

async function oldState() {
  const blob = await readBlob("state.json");
  if (!blob) throw new Error("State is missing");
  const value = JSON.parse(new TextDecoder().decode(blob.bytes)) as Moved | { moved?: undefined };
  if (value.moved === undefined) return { state: value as unknown, etag: blob.etag, moved: false };
  // The second look is for a request that came just before the import ended.
  if (await readObject(marker) && !await readObject("state.json")) throw new Error("State is missing after the move");
  return { state: value.state, etag: blob.etag, moved: true };
}

export async function readOldState() {
  return (await oldState()).state;
}

export async function moveState() {
  const { state, etag, moved } = await oldState();
  if (!moved) {
    await tryGoogle();
    try {
      await put("state.json", encode({ moved: now(), state }), {
        access: "private", contentType: "application/json", allowOverwrite: true, ifMatch: etag,
      });
    } catch (error) {
      if (error instanceof BlobPreconditionFailedError) return;
      throw error;
    }
  }
  if (await replaceObject("state.json", encode(state), "0", crypto.randomUUID())) await mark();
}

const mark = () => createObject(marker, now(), "text/plain");

// Blob is only marked when Google has shown that it can store, give back and delete.
async function tryGoogle() {
  const path = "test-" + crypto.randomUUID();
  await createObject(path, path, "text/plain");
  const stored = await readObject(path);
  await deleteObject(path);
  if (!stored || new TextDecoder().decode(stored.bytes) !== path || await readObject(path))
    throw new Error("Google storage does not work as expected");
}

export async function readOldPhoto(path: string) {
  return (await readBlob(path))?.bytes ?? null;
}

async function oldPhotos() {
  const { blobs, hasMore } = await list({ prefix: "photos/", limit: 1000 });
  if (hasMore) throw new Error("Too many photos for one list");
  return new Map(blobs.map(blob => [blob.pathname, blob.size]));
}

export async function comparePhotos() {
  const [state, old, current] = await Promise.all([readObject("state.json"), oldPhotos(), listPhotos()]);
  const used = state ? new TextDecoder().decode(state.bytes) : encode(await readOldState());
  // A file nobody refers to was deleted in the app, or should have been. It stays behind.
  const wanted = [...old].filter(([path]) => used.includes(path.slice("photos/".length, -".jpg".length)));
  return {
    moved: !!state,
    wanted: wanted.length,
    unused: old.size - wanted.length,
    missing: wanted.filter(([path]) => !current.has(path)).map(([path]) => path),
    different: wanted.filter(([path, size]) => current.has(path) && current.get(path) !== size).length,
  };
}

export async function copyPhotos() {
  const { moved, missing } = await comparePhotos();
  if (moved) await mark();
  for (const path of missing) {
    const bytes = await readOldPhoto(path);
    if (bytes) await createObject(path, bytes);
  }
}

// The way back: afterwards the app shows an error until the older version is deployed.
export async function moveBack() {
  const [stored, blob] = await Promise.all([readObject("state.json"), readBlob("state.json")]);
  if (!stored || !blob) throw new Error("Nothing to move back");
  const json = new TextDecoder().decode(stored.bytes);
  const old = await oldPhotos();
  for (const path of (await listPhotos()).keys()) {
    const photo = old.has(path) ? null : await readObject(path);
    if (photo) await put(path, photo.bytes, { access: "private", contentType: "image/jpeg" });
  }
  const write = crypto.randomUUID();
  if (!await replaceObject("state.json", encode({ moved: now(), state: JSON.parse(json) }), stored.generation, write))
    throw new Error("Somebody saved in between, try again");
  try {
    await put("state.json", json, {
      access: "private", contentType: "application/json", allowOverwrite: true, ifMatch: blob.etag,
    });
  } catch (error) {
    const marked = await readObject("state.json");
    if (marked?.write === write) await replaceObject("state.json", json, marked.generation, crypto.randomUUID());
    throw error;
  }
}
