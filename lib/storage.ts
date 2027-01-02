import "server-only";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createObject, deleteObject, pause, readObject, replaceObject } from "./google-storage";
import { finishMove, moveState, readOldPhoto, readOldState } from "./storage-move";

// Null means production. Nothing else may ever reach the live data.
function localFile(path: string) {
  if (!/^(?:state\.json|entrenos\.json|photos\/[\w-]+\.jpg)$/.test(path)) throw new Error("Invalid path");
  const directory = process.env.NODE_ENV === "development" && process.env.LOCAL_DATA_DIR;
  if (directory) return join(directory, "dev", path);
  if (process.env.VERCEL_ENV !== "production") throw new Error("Set LOCAL_DATA_DIR");
  return null;
}

function readLocal<T>(file: string) {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) as T : null;
}

function writeLocal(file: string, data: string | Uint8Array) {
  mkdirSync(dirname(file), { recursive: true });
  const temp = file + "." + crypto.randomUUID();
  writeFileSync(temp, data);
  renameSync(temp, file);
}

function parse<T>(bytes: ArrayBuffer): T {
  const value = JSON.parse(new TextDecoder().decode(bytes));
  if (value.moved) throw new Error("The data was moved back to Blob");
  return value;
}

export async function readDocument<T>(path: string, empty: T): Promise<T> {
  const file = localFile(path);
  if (file) return readLocal<T>(file) ?? empty;
  if (path !== "state.json") throw new Error("Only state is stored in production");
  const stored = await readObject(path);
  if (!stored) return await readOldState() as T;
  const value = parse<T>(stored.bytes);
  // Reading goes on without it; the next save insists.
  await finishMove().catch(error => console.error("The end of the move could not be noted", error));
  return value;
}

export async function updateDocument<T>(
  path: string,
  initialValue: () => Promise<T>,
  change: (current: T) => T,
): Promise<T> {
  if (path !== "state.json") throw new Error("Only state is writable");
  const file = localFile(path);
  if (file) {
    let value = readLocal<T>(file);
    if (value === null) {
      const initial = await initialValue();
      value = readLocal<T>(file) ?? initial;
    }
    const next = change(value);
    if (next !== value) writeLocal(file, JSON.stringify(next));
    return next;
  }
  const mine = new Set<string>();
  for (let attempt = 0; attempt < 12; attempt++) {
    const stored = await readObject(path);
    if (!stored) {
      await moveState();
      continue;
    }
    const value = parse<T>(stored.bytes);
    await finishMove();
    // An earlier try was stored although its answer never came. Running the change again would do it twice.
    if (stored.writes.some(write => mine.has(write))) return value;
    const next = change(value);
    if (next === value) return value;
    const write = crypto.randomUUID();
    mine.add(write);
    if (await replaceObject(path, JSON.stringify(next), stored.generation, [write, ...stored.writes])) return next;
    await pause(attempt);
  }
  throw new Error("The state could not be saved");
}

function photoFile(path: string) {
  if (!path.startsWith("photos/")) throw new Error("Invalid photo path");
  return localFile(path);
}

export async function writePhoto(path: string, bytes: ArrayBuffer) {
  const file = photoFile(path);
  if (file) writeLocal(file, new Uint8Array(bytes));
  else await createObject(path, bytes);
}

export async function readPhoto(path: string): Promise<ReadableStream | null> {
  const file = photoFile(path);
  const bytes = file ? existsSync(file) ? readFileSync(file) : null
    : (await readObject(path))?.bytes ?? await readOldPhoto(path);
  return bytes && new Response(bytes).body;
}

export async function deletePhoto(path: string) {
  const file = photoFile(path);
  if (file) rmSync(file, { force: true });
  else await deleteObject(path);
}
