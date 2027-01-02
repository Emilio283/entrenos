import "server-only";
import { accessToken, createObject, deleteObject, readObject } from "./google-storage";

export type Step = { name: string; error?: string };

// Stops at the first step that fails: the later ones would only repeat its error.
export async function checkGoogle() {
  const path = "test-" + crypto.randomUUID();
  const steps: Step[] = [];
  const run: [string, () => Promise<unknown>][] = [
    ["Sign in to Google", accessToken],
    ["Write a test file", () => createObject(path, path, "text/plain")],
    ["Read it again", async () => {
      const stored = await readObject(path);
      if (!stored || new TextDecoder().decode(stored.bytes) !== path) throw new Error("The file came back different");
    }],
    ["Delete it", () => deleteObject(path)],
    ["See that it is gone", async () => {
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
