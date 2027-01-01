import "server-only";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { BlobError, BlobPreconditionFailedError, get, put } from "@vercel/blob";
import type { Workout } from "./data";

// Everything lives in a single JSON file in a private Vercel Blob store.
// Outside production a different file is used, so testing never touches real data.
const PATH =
  process.env.VERCEL_ENV === "production" ? "entrenos.json" : "dev/entrenos.json";

const LOCAL_FILE =
  process.env.NODE_ENV === "development" ? process.env.LOCAL_DATA_FILE : undefined;

function readLocal(file: string): Workout[] {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

type Snapshot = { workouts: Workout[]; etag: string | null };

async function read(): Promise<Snapshot> {
  const res = await get(PATH, { access: "private", useCache: false });
  if (!res) return { workouts: [], etag: null };
  if (res.statusCode !== 200) throw new Error(`Respuesta inesperada del Blob: ${res.statusCode}`);
  return { workouts: await new Response(res.stream).json(), etag: res.blob.etag };
}

export async function listWorkouts() {
  return LOCAL_FILE ? readLocal(LOCAL_FILE) : (await read()).workouts;
}

/**
 * Reads, modifies and writes only if nobody changed the file in between (ETag).
 * If two people log at the same time, the second one retries on top of the new data.
 */
export async function updateWorkouts(change: (current: Workout[]) => Workout[]) {
  if (LOCAL_FILE) {
    const current = readLocal(LOCAL_FILE);
    const next = change(current);
    if (next !== current) {
      mkdirSync(dirname(LOCAL_FILE), { recursive: true });
      writeFileSync(LOCAL_FILE, JSON.stringify(next));
    }
    return next;
  }
  for (let attempt = 0; ; attempt++) {
    const { workouts, etag } = await read();
    const next = change(workouts);
    if (next === workouts) return workouts;
    try {
      await put(PATH, JSON.stringify(next), {
        access: "private",
        contentType: "application/json",
        ...(etag ? { allowOverwrite: true, ifMatch: etag } : { allowOverwrite: false }),
      });
      return next;
    } catch (error) {
      const conflict =
        error instanceof BlobPreconditionFailedError ||
        (etag === null && error instanceof BlobError);
      if (!conflict || attempt >= 7) throw error;
      await new Promise((r) => setTimeout(r, 50 * 2 ** attempt * (0.5 + Math.random())));
    }
  }
}
