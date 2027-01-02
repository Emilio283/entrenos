import { beforeEach, expect, test, vi } from "vitest";
import { updateState } from "@/lib/state";
import { deletePhoto } from "@/lib/storage";
import sharp from "sharp";
import { undoEmail } from "@/lib/domain/groups";
import type { State } from "@/lib/domain/types";
import { endSession, startSession } from "@/lib/session";
import { canReject } from "./invitation";
import { POST } from "./route";

let state: State;
let invite: string | undefined;
let confirmed: string | undefined;
const email = "ana@example.test";
const origin = "https://example.test";
vi.mock("@/lib/session", () => ({
  identity: async () => ({ email, invite, confirmed, version: "", picture: "https://lh3.googleusercontent.com/a/sample" }),
  endSession: vi.fn(), startSession: vi.fn(),
}));
vi.mock("@/lib/state", () => ({
  updateState: vi.fn(async (fn: (s: State) => State) => state = fn(state)),
  readState: async () => state, readFreshState: async () => state,
}));
vi.mock("@/lib/storage", () => ({ writePhoto: vi.fn(), deletePhoto: vi.fn(async () => {}) }));

beforeEach(() => {
  vi.clearAllMocks();
  invite = undefined;
  confirmed = undefined;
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

test.each([false, true])("rejecting a correction blocks re-entry and preserves undo (joined %s)", async joined => {
  state.people[0].joined = joined;
  state.people[0].correction = { id: "key", group: "g", old: "old@example.test", by: "admin", at: new Date().toISOString() };
  state.people.push({ ...state.people[0], id: "admin", email: "admin@example.test", joined: true });
  state.groups[0].admins.push("admin");
  state.groups[0].people.push({ id: "admin", name: "Admin" });
  expect(canReject(state, state.people[0])).toBe(true);
  const before = structuredClone(state);
  const result = await submit({ reject: "1" });
  expect(result.headers.get("location")).toBe(origin + "/no-soy");
  expect(state.people[0].correction).toEqual(before.people[0].correction);
  expect(state.people[0].email).toBeNull();
  expect((await submit({})).status).toBe(403);
  expect(endSession).toHaveBeenCalled();
  expect(undoEmail(state, "admin@example.test", "key").people[0].email).toBe("old@example.test");
});

test("a legacy account without a correction cannot be detached by a rejection", async () => {
  state.people[0].joined = true;
  expect(canReject(state, state.people[0])).toBe(false);
  expect((await submit({ reject: "1" })).status).toBe(403);
  expect(state.people[0].email).toBe(email);
});

test("a stale invitation cannot confirm a different group", async () => {
  expect((await submit({ returnTo: "/?group=other" })).status).toBe(403);
  expect(state.people[0].joined).toBe(false);
});

async function crop() {
  const image = await sharp({ create: { width:512, height:512, channels:3, background:"white" } }).jpeg().toBuffer();
  return new Blob([new Uint8Array(image)]);
}

test("a chosen 512px crop wins over Google and invalid photos never confirm", async () => {
  expect((await submit({ photo: new Blob(["invalid"]) })).status).toBe(400);
  expect(state.people[0].joined).toBe(false);
  expect((await submit({ photo: await crop() })).status).toBe(303);
  expect(state.people[0].photo).toMatch(/^\/api\/people\/photos\//);
  expect(state.people[0].joined).toBe(true);
});

test.each([false, true])("a stored confirmation survives a conflict (photo %s)", async upload => {
  state.people[0].photo = "/api/people/photos/old";
  vi.mocked(updateState).mockImplementationOnce(async change => {
    state = change(state);
    return state = change(state);
  });
  const result = await submit(upload ? { photo: await crop() } : {});
  expect(result.status).toBe(303);
  expect(deletePhoto).toHaveBeenCalledTimes(upload ? 1 : 0);
  if (upload) expect(deletePhoto).toHaveBeenCalledWith("photos/old.jpg");
  const again = { ...state };
  expect((await submit({ name: "Otra" })).headers.get("location")).toBe(origin + "/");
  expect(state).toEqual(again);
});

test.each([false, true])("the bell of somebody new starts at zero (joined %s)", async joined => {
  state.people[0].joined = joined;
  await submit({});
  expect(state.people[0].bellReadAt).toEqual(expect.any(String));
});

test("a failed answer never deletes the saved confirmation photo", async () => {
  const error = new Error("lost answer");
  vi.mocked(updateState).mockImplementationOnce(async change => {
    state = change(state);
    throw error;
  });
  await expect(submit({ photo: await crop() })).rejects.toBe(error);
  expect(deletePhoto).not.toHaveBeenCalled();
});

test("a concurrent different photo stays and ours is removed", async () => {
  vi.mocked(updateState).mockImplementationOnce(async change => {
    change(state);
    Object.assign(state.people[0], { name: "Ana", joined: true, photo: "/api/people/photos/other" });
    return state = change(state);
  });
  expect((await submit({ photo: await crop() })).status).toBe(303);
  expect(state.people[0].photo).toBe("/api/people/photos/other");
  expect(deletePhoto).toHaveBeenCalledOnce();
});

test.each([true, false])("a linked retry requires the invitation to have been accepted (%s)", async accepted => {
  invite = "link";
  state.people[0].photo = "/api/people/photos/old";
  state.groups[0].people = [];
  state.groups[0].invitations = [{ id: invite, person: "a", email, name: "Ana", at: "" }];
  vi.mocked(updateState).mockImplementationOnce(async change => {
    const next = change(state);
    if (accepted) state = next;
    else state.people = next.people;
    return state = change(state);
  });
  const result = await submit({});
  expect(result.headers.get("location")).toBe(origin + (accepted ? "/g/g?welcome=1" : "/?invite=link"));
});

test.each([true, false])("a lost linked confirmation returns to the same welcome page (cookie updated %s)", async updated => {
  invite = "link";
  state.groups[0].people = [];
  state.groups[0].invitations = [{ id: invite, person: "a", email, name: "Ana", at: "" }];
  const photo = await crop();
  const first = await submit({ photo });
  expect(first.headers.get("location")).toBe(origin + "/g/g?welcome=1");
  const saved = structuredClone(state);
  if (updated) {
    const issued = vi.mocked(startSession).mock.lastCall![1];
    invite = issued?.invite;
    confirmed = issued?.confirmed;
  }
  const retry = await submit({ photo });
  expect(retry.headers.get("location")).toBe(first.headers.get("location"));
  expect(state).toEqual(saved);
  expect(startSession).toHaveBeenLastCalledWith(email, expect.objectContaining({ id: "a", version: "" }));
});
