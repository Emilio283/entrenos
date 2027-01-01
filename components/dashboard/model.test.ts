import { expect, test } from "vitest";
import type { Post } from "@/lib/domain/posts";
import { standings, album } from "./model";

const members = Array.from({ length: 12 }, (_, i) => ({
  id: String(i), name: String(i), joined: true, photo: null,
}));
const post: Post = {
  id: "a", date: "2026-10-01", type: "gym", people: ["1", "2"], mine: false,
  photos: [{ id: "p", by: "1", once: true, opened: true, seenBy: [] }], createdAt: "",
};

test.each([4, 5, 8, 12])("shows five plus me at most for %i members", size => {
  const group = members.slice(0, size);
  const me = String(size - 1);
  const result = standings(group, [post], me, false);
  expect(result.rows).toHaveLength(Math.min(size, 6));
  expect(result.rows.at(-1)?.person.id).toBe(me);
  expect(result.rows[1].place).toBe(1);
  expect(standings(group, [post], "1", false).rows).toHaveLength(Math.min(size, 5));
  expect(standings(group, [post], me, true).rows).toHaveLength(size);
});

test("counts each participant and ranks by selected type", () => {
  const other = { ...post, people: ["8"], type: "otro" as const };
  const result = standings(members, [post, other], "1", false, "otro");
  expect(result.options.slice(0, 2)).toEqual([["gym", 2], ["otro", 1]]);
  expect(result.rows[0].person.id).toBe("8");
});

test("filters by month and participant, keeps locked photos and skips missing ones", () => {
  const posts = [post, { ...post, date: "2025-10-01" }, { ...post, photos: [] }];
  expect(album(posts, "2026-10", "2")).toEqual([post]);
  expect(album(posts, "", "3")).toEqual([]);
  expect(album(posts, "", "")).toHaveLength(2);
});
