import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { BlobError, BlobPreconditionFailedError, del, get, put } from "@vercel/blob";

export type Document<T> = { value: T; etag: string | null };

function location(path: string) {
  if (!/^(?:state\.json|entrenos\.json|photos\/[\w-]+\.jpg)$/.test(path)) {
    throw new Error("Invalid path");
  }
  const directory = process.env.NODE_ENV === "development" && process.env.LOCAL_DATA_DIR;
  const key = !directory && process.env.VERCEL_ENV === "production" ? path : "dev/" + path;
  return { key, file: directory ? join(directory, key) : null };
}

function readLocal<T>(file: string, empty: T): Document<T> {
  if (!existsSync(file)) return { value: empty, etag: null };
  const json = readFileSync(file, "utf8");
  return { value: JSON.parse(json), etag: json };
}

function writeLocal(file: string, data: string | Uint8Array) {
  mkdirSync(dirname(file), { recursive: true });
  const temp = file + "." + crypto.randomUUID();
  writeFileSync(temp, data);
  renameSync(temp, file);
}

async function readBlob(key: string, useCache = false) {
  const result = await get(key, { access: "private", useCache });
  if (result && result.statusCode !== 200) throw new Error("Unexpected Blob response");
  return result;
}

export async function readDocument<T>(path: string, empty: T): Promise<Document<T>> {
  const { file, key } = location(path);
  if (file) return readLocal(file, empty);
  const result = await readBlob(key);
  if (!result) return { value: empty, etag: null };
  // The CDN marks compressed answers as weak (W/"x"), but the store only accepts "x" in ifMatch.
  const etag = result.blob.etag.replace(/^W\//, "");
  return { value: await new Response(result.stream).json(), etag };
}

export async function updateDocument<T>(
  path: string,
  initialValue: () => Promise<T>,
  change: (current: T) => T,
): Promise<T> {
  if (path !== "state.json") throw new Error("Only state is writable");
  const { file, key } = location(path);
  let initial: T | undefined;
  for (let attempt = 0; ; attempt++) {
    const stored = file ? readLocal<T | null>(file, null) : await readDocument<T | null>(path, null);
    if (stored.value === null && initial === undefined) {
      initial = await initialValue();
      continue;
    }
    const { etag } = stored;
    const value = stored.value ?? initial as T;
    const next = change(value);
    if (next === value) return value;
    const json = JSON.stringify(next);
    if (file) {
      writeLocal(file, json);
      return next;
    }
    try {
      await put(key, json, {
        access: "private",
        contentType: "application/json",
        ...(etag ? { allowOverwrite: true, ifMatch: etag } : { allowOverwrite: false }),
      });
      return next;
    } catch (error) {
      const conflict =
        error instanceof BlobPreconditionFailedError || (etag === null && error instanceof BlobError);
      if (!conflict || attempt >= 7) throw error;
      await new Promise((resolve) => setTimeout(resolve, 50 * 2 ** attempt * (0.5 + Math.random())));
    }
  }
}

function photoLocation(path: string) {
  if (!path.startsWith("photos/")) throw new Error("Invalid photo path");
  return location(path);
}

export async function writePhoto(path: string, bytes: ArrayBuffer) {
  const { file, key } = photoLocation(path);
  if (file) return writeLocal(file, new Uint8Array(bytes));
  await put(key, bytes, { access: "private", contentType: "image/jpeg" });
}

export async function readPhoto(path: string, useCache = false): Promise<ReadableStream | null> {
  const { file, key } = photoLocation(path);
  if (file) return existsSync(file) ? new Response(readFileSync(file)).body : null;
  return (await readBlob(key, useCache))?.stream ?? null;
}

export async function deletePhoto(path: string) {
  const { file, key } = photoLocation(path);
  if (file) rmSync(file, { force: true });
  else await del(key);
}
