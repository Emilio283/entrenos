import "server-only";
import { BlobError, BlobPreconditionFailedError, get, put } from "@vercel/blob";
import type { Workout } from "./data";

// Everything lives in a single JSON file in a private Vercel Blob store.
// Outside production a different file is used, so testing never touches real data.
const PATH =
  process.env.VERCEL_ENV === "production" ? "entrenos.json" : "dev/entrenos.json";

type Snapshot = { workouts: Workout[]; etag: string | null };

async function read(): Promise<Snapshot> {
  const res = await get(PATH, { access: "private", useCache: false });
  if (!res) return { workouts: [], etag: null };
  if (res.statusCode !== 200) throw new Error(`Respuesta inesperada del Blob: ${res.statusCode}`);
  return { workouts: await new Response(res.stream).json(), etag: res.blob.etag };
}

export async function listWorkouts() {
  return (await read()).workouts;
}

/**
 * Reads, modifies and writes only if nobody changed the file in between (ETag).
 * If two people log at the same time, the second one retries on top of the new data.
 */
export async function updateWorkouts(change: (current: Workout[]) => Workout[]) {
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
