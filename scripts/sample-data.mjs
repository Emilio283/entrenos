import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fixtures } from "./sample-fixtures.mjs";

if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
  throw new Error("Local development only");
}
// Where lib/storage.ts looks in development. Its own code only runs inside Next.
const folder = join(process.env.LOCAL_DATA_DIR || ".data", "dev");

const { state, files } = fixtures(process.argv[2], process.argv[3]);
await mkdir(join(folder, "photos"), { recursive: true });
for (const [id, name] of files) {
  await copyFile(new URL("./sample-photos/" + name + ".jpg", import.meta.url), join(folder, "photos", id + ".jpg"));
}
await writeFile(join(folder, "state.json"), JSON.stringify(state));
console.log(`2026-11-28 · ${state.people[0].email} · /g/entrenos · ${state.groups[0].people.length} members · ${state.workouts.length} workouts · ${files.size} pictures`);
