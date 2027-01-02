import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { State } from "@/lib/domain/types";
import { deletePhoto } from "@/lib/storage";
import { canRead, Forbidden } from "./photos";
import { expireRemovals, removeOrRestore } from "./removal";

vi.mock("@/lib/storage", () => ({ deletePhoto: vi.fn() }));
vi.mock("@/lib/state", () => ({
  updateState: async (change: (state: State) => State) => state = change(state),
}));

const photo = "/api/people/photos/old";
const email = "a@example.test";
let state: State;

beforeEach(() => {
  vi.useFakeTimers();
  state = {
    people: [{ id: "a", email, photo, joined: true, messages: {}, language: null, theme: null }],
    groups: [{ id: "g", name: "Group", people: [{ id: "a", name: "Ana" }], admins: [], types: [] }],
    workouts: [],
  };
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

it("hides the old photo but keeps its file through undo and cleanup", async () => {
  const removal = await removeOrRestore(email, "a", "g");
  expect(canRead(state, "a", photo)).toBe(false);
  vi.advanceTimersByTime(6500);
  await expireRemovals();
  await removeOrRestore(email, "a", "g", removal!.key);
  vi.advanceTimersByTime(12000);
  await expireRemovals();
  expect(state.people[0].photo).toBe(photo);
  expect(deletePhoto).not.toHaveBeenCalled();
});

it("never restores an expired file even if cleanup and undo arrive together", async () => {
  const removal = await removeOrRestore(email, "a", "g");
  vi.advanceTimersByTime(12000);
  await expect(removeOrRestore(email, "a", "g", removal!.key)).rejects.toThrow(Forbidden);
  await expireRemovals();
  expect(deletePhoto).toHaveBeenCalledWith("photos/old.jpg");
  await expect(removeOrRestore(email, "a", "g", removal!.key)).rejects.toThrow(Forbidden);
  expect(state.people[0].photo).toBeNull();
});

it("rejects another account, a stale group, a forged key and replacing a newer picture", async () => {
  const removal = await removeOrRestore(email, "a", "g");
  await expect(removeOrRestore("b@example.test", "a", "g", removal!.key)).rejects.toThrow(Forbidden);
  await expect(removeOrRestore(email, "a", "gone", removal!.key)).rejects.toThrow(Forbidden);
  await expect(removeOrRestore(email, "a", "g", "wrong")).rejects.toThrow(Forbidden);
  state.people[0].photo = "/api/people/photos/new";
  await expect(removeOrRestore(email, "a", "g", removal!.key)).rejects.toThrow(Forbidden);
  expect(state.people[0].photo).toBe("/api/people/photos/new");
});
