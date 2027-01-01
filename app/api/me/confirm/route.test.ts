import { beforeEach, expect, test, vi } from "vitest";
import sharp from "sharp";
import type { State } from "@/lib/domain/types";
import { endSession } from "@/lib/session";
import { POST } from "./route";

let state: State;
const email = "ana@example.test";
const origin = "https://example.test";
vi.mock("@/lib/session", () => ({
  identity: async () => ({ email, version: "", picture: "https://lh3.googleusercontent.com/a/sample" }),
  endSession: vi.fn(),
}));
vi.mock("@/lib/state", () => ({
  updateState: async (fn: (s: State) => State) => state = fn(state),
  readState: async () => state,
}));
vi.mock("@/lib/storage", () => ({ writePhoto: vi.fn(), deletePhoto: vi.fn() }));

beforeEach(() => {
  state = {
    groups: [{ id: "g", name: "Group", admins: [], types: [], people: [{ id: "a", name: "Ana" }] }],
    people: [{ id: "a", email, joined: false, photo: null, theme: null, language: null, messages: {} }],
    workouts: [],
  };
});

function submit(fields: Record<string, string | Blob>) {
  const body = new FormData();
  body.set("id", "a");
  body.set("name", "Ana");
  for (const [key, value] of Object.entries(fields)) body.set(key, value);
  return POST(new Request(origin + "/api/me/confirm", { method: "POST", headers: { origin }, body }));
}

test("a rejected correction signs out without destroying the admin's undo", async () => {
  state.people[0].correction = { id: "key", group: "g", old: "old@example.test", by: "admin", at: new Date().toISOString() };
  const before = structuredClone(state);
  const result = await submit({ reject: "1" });
  expect(result.headers.get("location")).toBe(origin + "/no-soy");
  expect(state).toEqual(before);
  expect(endSession).toHaveBeenCalled();
});

test("a stale invitation cannot confirm a different group", async () => {
  expect((await submit({ returnTo: "/?group=other" })).status).toBe(403);
  expect(state.people[0].joined).toBe(false);
});

test("a chosen 512px crop wins over Google and invalid photos never confirm", async () => {
  expect((await submit({ photo: new Blob(["invalid"]) })).status).toBe(400);
  expect(state.people[0].joined).toBe(false);
  const image = await sharp({ create: { width:512, height:512, channels:3, background:"white" } }).jpeg().toBuffer();
  expect((await submit({ photo: new Blob([new Uint8Array(image)]) })).status).toBe(303);
  expect(state.people[0].photo).toMatch(/^\/api\/people\/photos\//);
  expect(state.people[0].joined).toBe(true);
});
