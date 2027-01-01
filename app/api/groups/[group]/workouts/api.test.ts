import "@/lib/testing/cookies";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import sharp from "sharp";
import { expect, test, vi } from "vitest";
import { startSession } from "@/lib/session";
import { updateState, readState } from "@/lib/state";
import { readPhoto } from "@/lib/storage";
import { mutate } from "./mutate";

vi.mock("@/lib/today", () => ({ today: async () => "2026-01-01" }));

test("retry, replace, leave and undo a shared workout", async () => {
  const dir = mkdtempSync(tmpdir() + "/workout-");
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("LOCAL_DATA_DIR", dir);
  vi.stubEnv("SESSION_SECRET", crypto.randomUUID());
  try {
    const { people: [a,b] } = await updateState(s => ({
      ...s, people: s.people.map(p => ({ ...p, email: p.id })),
    }));
    await startSession(a.id);
    const jpeg = await sharp({create:{width:2,height:2,channels:3,background:"white"}}).jpeg().toBuffer();
    const run = (action: Parameters<typeof mutate>[2], bytes = new Uint8Array(jpeg)) => {
      const body = new FormData();
      body.set("data", JSON.stringify({ id:"w", type:"gym", people:[b.id] }));
      body.set("photo", new Blob([bytes], {type:"image/jpeg"}));
      return mutate(new Request("https://example.test",{method:"POST",body}), "entrenos", action, "w");
    };
    expect((await run("save",new Uint8Array([255,216,255]))).status).toBe(400);
    const post = await (await run("save")).json();
    expect(post.people).toEqual([a.id,b.id]);
    expect(await (await run("save")).json()).toEqual(post);
    expect((await run("edit")).ok).toBe(true);
    expect(await readPhoto("photos/"+post.photos[0].id+".jpg")).toBeNull();
    await startSession(b.id);
    expect((await run("edit")).status).toBe(403);
    expect((await run("rejoin")).ok).toBe(false);
    expect((await run("leave")).ok).toBe(true);
    expect((await readState()).workouts[0].people).toEqual([a.id]);
    expect((await run("rejoin")).ok).toBe(true);
    expect((await readState()).workouts).toMatchObject([{people:[a.id,b.id]}]);
  } finally {
    rmSync(dir,{recursive:true});
    vi.unstubAllEnvs();
  }
});
