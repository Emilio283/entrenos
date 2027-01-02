import { expect, it, vi } from "vitest";
import { choose, optimistic } from "./reactions";
import { writeInOrder } from "./use-thread";
import type { Kind } from "@/lib/domain/responses";

it("updates counts immediately, changes only my vote and rolls back without changing the original", () => {
  const original = [{ by: "other", kind: "heart" as const, at: "" }];
  const added = optimistic(original, "me", "fire");
  expect(added.map(r => r.kind)).toEqual(["heart", "fire"]);
  const changed = optimistic(added, "me", "clap");
  expect(changed.map(r => r.kind)).toEqual(["heart", "clap"]);
  expect(optimistic(changed, "me", null)).toEqual(original);
  expect(optimistic(original, "me", undefined)).toBe(original);
  expect(original).toHaveLength(1);
});

it("accepts a second press before the first completes and only saves the latest intent", async () => {
  const save = vi.fn(async (kind: Kind | null) => kind !== undefined);
  const pending = choose("post", "heart", save);
  void choose("post", "fire", save);
  void choose("post", null, save);
  expect(save).toHaveBeenCalledTimes(1);
  await pending;
  expect(save.mock.calls).toEqual([["heart"], [null]]);
});

it("skips a redundant write and releases a failed choice for retry", async () => {
  const save = vi.fn(async () => true);
  const pending = choose("a", "heart", save);
  void choose("a", null, save);
  void choose("a", "heart", save);
  await pending;
  expect(save).toHaveBeenCalledTimes(1);
  save.mockResolvedValueOnce(false);
  await choose("a", "heart", save);
  await choose("a", "heart", save);
  expect(save).toHaveBeenCalledTimes(3);
});

it("orders comment and reaction results on a post while other posts stay independent", async () => {
  const calls: string[] = [];
  const write = (post: string, name: string) => writeInOrder(post, async () => {
    calls.push(name);
    return true;
  });
  const saves = [write("a", "comment"), write("a", "reaction"), write("b", "other")];
  expect(calls).toEqual(["comment", "other"]);
  await Promise.all(saves);
  expect(calls).toEqual(["comment", "other", "reaction"]);
});
