import { jar } from "@/lib/testing/cookies";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { getSession, startSession } from "@/lib/session";
import { readState, updateState } from "@/lib/state";
import type { State } from "@/lib/domain/types";
import { signOutOthers } from "./account-sessions";

vi.mock("@/lib/state", () => ({ readState: vi.fn(), updateState: vi.fn() }));
const email = "ana@example.test";
let state: State;

beforeEach(async () => {
  vi.stubEnv("SESSION_SECRET", crypto.randomUUID());
  state = { groups: [], workouts: [], people: ["ana", "bea"].map(id => ({
    id, name: id, email: id + "@example.test", language: null, theme: null, photo: null, messages: {}, joined: true,
  })) };
  vi.mocked(readState).mockImplementation(async () => state);
  vi.mocked(updateState).mockImplementation(async change => state = change(state));
  await startSession(email, { id: "ana" });
});

afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });

test("only this session stays signed in and other people are unaffected", async () => {
  const [[cookie, original]] = jar;
  expect(await signOutOthers("ana")).toBe(true);
  expect(await getSession()).toMatchObject({ email });
  expect(state.people[1].version).toBeUndefined();
  jar.set(cookie, original);
  expect(await getSession()).toBeNull();
  expect(await signOutOthers("ana")).toBe(false);
});

test("a stale session cannot rotate a newer session on retry", async () => {
  vi.mocked(updateState).mockImplementationOnce(async change => {
    change(state);
    state.people[0].version = "new";
    return state = change(state);
  });
  expect(await signOutOthers("ana")).toBe(false);
  expect(state.people[0].version).toBe("new");
  expect(await getSession()).toBeNull();
});


test("switching accounts while a confirmation is open cannot sign out the new account", async () => {
  expect(await signOutOthers("bea")).toBe(false);
  expect(updateState).not.toHaveBeenCalled();
});
