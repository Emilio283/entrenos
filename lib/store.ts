import "server-only";
import { BlobError, BlobPreconditionFailedError, get, put } from "@vercel/blob";
import type { Workout } from "./data";

// Todo vive en un único JSON dentro de un Vercel Blob privado.
// Fuera de producción se usa otro archivo, así las pruebas no tocan los datos reales.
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
 * Lee, modifica y escribe solo si nadie cambió el archivo en el medio (ETag).
 * Si dos personas anotan a la vez, la segunda reintenta sobre los datos nuevos.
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
