import "server-only";
import { accessToken, createObject, deleteObject, listObjects, readObject, replaceObject } from "./google-storage";

export type Step = { name: string; error?: string };

// Stops at the first step that fails: the later ones would only repeat its error.
export async function checkGoogle() {
  const path = "test-" + crypto.randomUUID();
  const steps: Step[] = [];
  let generation = "";
  const read = async (text: string) => {
    const stored = await readObject(path);
    if (!stored || new TextDecoder().decode(stored.bytes) !== text) throw new Error("The file came back different");
    generation = stored.generation;
  };
  const run: [string, () => Promise<unknown>][] = [
    ["Sign in to Google", accessToken],
    ["Write a test file", () => createObject(path, "one", "text/plain")],
    ["Read it again", () => read("one")],
    ["Find it in the list", async () => {
      if (!(await listObjects("test-")).has(path)) throw new Error("The file is not in the list");
    }],
    ["Replace it", async () => {
      const first = generation;
      for (let attempt = 0; attempt < 3 && !await replaceObject(path, "two", first, [path]); attempt++);
      await read("two");
      if (!(await readObject(path))?.writes.includes(path)) throw new Error("The name of the save is missing");
      generation = first;
    }],
    ["Refuse a save on an old version", async () => {
      if (await replaceObject(path, "three", generation, [path])) throw new Error("The old version was accepted");
      await read("two");
    }],
    ["Delete it", () => deleteObject(path)],
    ["A missing file answers 404", async () => {
      if (await readObject(path)) throw new Error("The file is still there");
    }],
  ];
  for (const [name, step] of run) {
    try {
      await step();
      steps.push({ name });
    } catch (error) {
      steps.push({ name, error: error instanceof Error ? error.message : String(error) });
      break;
    }
  }
  return steps;
}
