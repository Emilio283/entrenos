import { expect, it } from "vitest";
import type { Post } from "@/lib/domain/posts";
import { canAttach, latestPersonal, newsSince } from "./rules";

const tagged: Post = {
  notes: [],
  id: "tag", people: ["a", "b"], mine: false, type: "gym",
  date: "2026-12-31", createdAt: "2026-12-31T15:00:00Z",
  photos: [{ id: "photo", by: "a", once: true, opened: false, seenBy: [] }],
};
const own = { ...tagged, id: "own", mine: true, photos: [] };

it("includes tags and older dates, skipping my posts and previous visits", () => {
  const old = { ...tagged, id: "old" };
  expect(newsSince([own, tagged, old], new Set(["old"]))).toEqual([tagged]);
});

it("limits the first visit to the latest three other workouts", () => {
  const posts = [own, tagged, tagged, tagged, tagged];
  expect(newsSince(posts, null)).toEqual([tagged, tagged, tagged]);
});

it("offers a slot only to participants without their own photo", () => {
  expect(canAttach(tagged, "a")).toBe(false);
  expect(canAttach(tagged, "b")).toBe(true);
  expect(canAttach(tagged, "c")).toBe(false);
  expect(canAttach(own, "b")).toBe(true);
});

it("prefers the last personal photo, then a workout, then gallery", () => {
  expect(latestPersonal([own, tagged], "a")).toBe(tagged);
  expect(latestPersonal([own, tagged], "b")).toBe(own);
  expect(latestPersonal([own, tagged], "c")).toBeUndefined();
});
