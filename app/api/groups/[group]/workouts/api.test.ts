import "@/lib/testing/cookies";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import sharp from "sharp";
import { beforeEach, expect, test, vi } from "vitest";
import { startSession } from "@/lib/session";
import { updateState, readState } from "@/lib/state";
import { readPhoto } from "@/lib/storage";
import { mutate } from "./mutate";

vi.mock("@/lib/today", () => ({ today: async () => "2026-01-01" }));

beforeEach(async () => {
  const dir = mkdtempSync(tmpdir() + "/workout-");
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("LOCAL_DATA_DIR", dir);
  vi.stubEnv("SESSION_SECRET", crypto.randomUUID());
  return () => {
    rmSync(dir, { recursive: true });
    vi.unstubAllEnvs();
  };
});

async function signIn() {
  const { people: [a,b] } = await updateState(s => ({
    ...s, people: s.people.map(p => ({ ...p, email: p.id })),
  }));
  await startSession(a.id);
  return { a, b };
}

test("only enabled group types can be selected, but edits can retain hidden types", async () => {
  await signIn();
  const setTypes = (shown: boolean) => updateState(state => ({
    ...state,
    groups: state.groups.map(group => ({
      ...group, types: [{ id: "rowing", name: "Rowing", photo: null, shown }],
    })),
  }));
  const submit = (action: "save" | "edit", type: string, id = "row") => {
    const body = new FormData();
    body.set("data", JSON.stringify({ id, type }));
    return mutate(new Request("https://example.test", { method: "POST", body }),
      "entrenos", action, action === "edit" ? id : undefined);
  };
  await setTypes(true);
  expect((await submit("save", "gym")).status).toBe(400);
  expect((await submit("save", "rowing")).ok).toBe(true);
  await setTypes(false);
  expect((await submit("save", "rowing", "new")).status).toBe(400);
  expect((await submit("edit", "rowing")).ok).toBe(true);
  expect((await submit("edit", "otro")).ok).toBe(true);
  expect((await submit("edit", "rowing")).status).toBe(400);
});

test("retry, replace, leave and undo a shared workout", async () => {
  const { a, b } = await signIn();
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
});

test("notes count graphemes and normalized line breaks and belong to the session", async () => {
  const { a, b } = await signIn();
  const submit = (action: "save" | "join" | "edit", note: unknown) => {
    const body = new FormData();
    body.set("data", JSON.stringify({ note, by: a.id, ...(action === "save" && { type: "gym" }) }));
    return mutate(new Request("https://example.test", { method: "POST", body }), "entrenos", action, "n");
  };
  const text = "🏋🏽‍♀️".repeat(250);
  for (const invalid of [text + "a", "a\nb\nc\nd\ne", { by: b.id, text }]) {
    expect((await submit("save", invalid)).status).toBe(400);
  }
  const first = { by: a.id, text };
  expect((await (await submit("save", " " + text + " ")).json()).notes).toEqual([first]);
  await startSession(b.id);
  const second = { by: b.id, text: "a\nb\nc\nd" };
  expect((await (await submit("join", " a\r\nb\nc\nd ")).json()).notes).toEqual([first, second]);
  expect((await (await submit("edit", "  ")).json()).notes).toEqual([first]);
  expect((await readState()).workouts[0].notes).toEqual([first]);
});
