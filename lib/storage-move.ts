import "server-only";
import { BlobPreconditionFailedError, get, list, put } from "@vercel/blob";
import { checkGoogle } from "./google-check";
import { createObject, listObjects, pause, readObject, replaceObject } from "./google-storage";

// Temporary, for the move from Vercel Blob. Remove it with app/api/storage once the copy is checked.
// The first save marks Blob's state as moved, so that an older deployment fails instead of saving there.
type Moved = { moved: string; state: unknown };
// Exists in Google once the state was imported. From then on a missing state is a loss to repair by hand.
// To allow the import again, delete this file in the bucket.
const marker = "moved.txt";
// Exists once every photo in use was copied. From then on a photo missing in Google was deleted in the app.
const photosMarker = "photos-moved.txt";
const now = () => new Date().toISOString();
const encode = (value: unknown) => JSON.stringify(value);

async function readBlob(key: string) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await readBlobOnce(key);
    } catch (error) {
      if (attempt >= 2) throw error;
      await pause(attempt);
    }
  }
}

async function readBlobOnce(key: string) {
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
    // Blob is only marked when Google has shown that it can store, give back and delete.
    const failed = (await checkGoogle()).find(step => step.error);
    if (failed) throw new Error(failed.name + ": " + failed.error);
    try {
      await put("state.json", encode({ moved: now(), state }), {
        access: "private", contentType: "application/json", allowOverwrite: true, ifMatch: etag,
      });
    } catch (error) {
      if (error instanceof BlobPreconditionFailedError) return;
      throw error;
    }
  }
  await replaceObject("state.json", encode(state), "0", []);
}

let finished = false;

// Runs whenever the state was found in Google: the answer to the import itself may have been lost.
export async function finishMove() {
  if (finished) return;
  try {
    await createObject(marker, now(), "text/plain");
    finished = true;
  } catch (error) {
    console.error("moved.txt could not be written", error);
  }
}

export async function readOldPhoto(path: string) {
  if (await readObject(photosMarker)) return null;
  return (await readBlob(path))?.bytes ?? null;
}

async function oldPhotos() {
  const { blobs, hasMore } = await list({ prefix: "photos/", limit: 1000 });
  if (hasMore) throw new Error("Too many photos for one list");
  return new Map(blobs.map(blob => [blob.pathname, blob.size]));
}

const decode = (bytes: ArrayBuffer) => JSON.parse(new TextDecoder().decode(bytes)) as Moved | { moved?: undefined };
const plain = (value: ReturnType<typeof decode>) => value.moved === undefined ? value : value.state;

export async function comparePhotos() {
  const [stored, old, current] = await Promise.all([readObject("state.json"), oldPhotos(), listObjects("photos/")]);
  const used = stored ? new TextDecoder().decode(stored.bytes) : encode(await readOldState());
  // A file nobody refers to was deleted in the app, or should have been. It stays behind.
  const wanted = [...old].filter(([path]) => used.includes(path.slice("photos/".length, -".jpg".length)));
  return {
    moved: !!stored,
    back: !!stored && decode(stored.bytes).moved !== undefined,
    wanted: wanted.length,
    unused: old.size - wanted.length,
    missing: wanted.filter(([path]) => !current.has(path)).map(([path]) => path),
    different: wanted.filter(([path, size]) => current.has(path) && current.get(path) !== size).length,
  };
}

export async function copyPhotos() {
  for (const path of (await comparePhotos()).missing) {
    const bytes = (await readBlob(path))?.bytes;
    if (bytes) await createObject(path, bytes);
  }
  const { moved, missing, different } = await comparePhotos();
  if (moved && !missing.length && !different) await createObject(photosMarker, now(), "text/plain");
}

// The way back: afterwards the app shows an error until the older version is deployed.
// Google is closed before Blob opens, so at no moment do two versions save in two places.
// Every step looks first at what is already done: after a failure, run it again.
export async function moveBack() {
  const stored = await readObject("state.json");
  if (!stored) throw new Error("Nothing to move back");
  const value = decode(stored.bytes);
  const state = plain(value);
  const old = await oldPhotos();
  for (const path of (await listObjects("photos/")).keys()) {
    const photo = old.has(path) ? null : await readObject(path);
    if (photo) await put(path, photo.bytes, { access: "private", contentType: "image/jpeg", allowOverwrite: true });
  }
  if (value.moved === undefined) {
    const write = crypto.randomUUID();
    if (!await replaceObject("state.json", encode({ moved: now(), state }), stored.generation, [write])
      && !(await readObject("state.json"))?.writes.includes(write))
      throw new Error("Google did not confirm, or somebody saved in between. Try again");
  }
  await openBlob(state);
}

async function openBlob(state?: unknown) {
  const blob = await readBlob("state.json");
  if (!blob) throw new Error("State is missing in Blob");
  const value = decode(blob.bytes);
  // Already open: an earlier try was stored although its answer never came.
  if (value.moved === undefined) return;
  try {
    await put("state.json", encode(state ?? value.state), {
      access: "private", contentType: "application/json", allowOverwrite: true, ifMatch: blob.etag,
    });
  } catch (error) {
    const now = await readBlob("state.json");
    if (!now || decode(now.bytes).moved !== undefined) throw error;
  }
}

// Only for a move that Google refused half way: Blob has the whole state, Google never had one.
export async function cancelMove() {
  const stored = await readObject("state.json").catch(() => null);
  if (stored) throw new Error("Google has the data. Use Go back instead");
  const blob = await readBlob("state.json");
  const { moved } = blob ? decode(blob.bytes) : {};
  // Google may be refusing just now and still have newer data. An hour later that is likely.
  if (moved && Date.now() - Date.parse(moved) > 60 * 60 * 1000)
    throw new Error("The move began more than an hour ago. Google may have newer data, see the steps by hand");
  await openBlob();
}

// For a way back that Blob refuses: the app goes on with Google.
export async function stayWithGoogle() {
  const [stored, blob] = await Promise.all([readObject("state.json"), readBlob("state.json")]);
  const value = stored && decode(stored.bytes);
  if (!stored || value?.moved === undefined) return;
  if (!blob || decode(blob.bytes).moved === undefined) throw new Error("Blob is open again. Deploy the older version");
  const write = crypto.randomUUID();
  if (!await replaceObject("state.json", encode(value.state), stored.generation, [write])
    && !(await readObject("state.json"))?.writes.includes(write)) throw new Error("Google did not confirm. Try again");
}
