import { readFile } from "node:fs/promises";
import { updateDocument, writePhoto } from "../lib/storage.ts";
import { fixtures } from "./sample-fixtures.mjs";

if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
  throw new Error("Local development only");
}
process.env.NODE_ENV = "development";
process.env.LOCAL_DATA_DIR ||= ".data";

const { state, files } = fixtures(process.argv[2], process.argv[3]);
const images = new Map();
for (const [id, name] of files) {
  if (!images.has(name)) {
    const bytes = await readFile(new URL("./sample-photos/" + name + ".jpg", import.meta.url));
    images.set(name, Uint8Array.from(bytes).buffer);
  }
  await writePhoto("photos/" + id + ".jpg", images.get(name));
}
await updateDocument("state.json", async () => null, () => state);
console.log(`2026-11-28 · ${state.people[0].email} · /g/entrenos · ${state.groups[0].people.length} members · ${state.workouts.length} workouts · ${files.size} pictures`);
