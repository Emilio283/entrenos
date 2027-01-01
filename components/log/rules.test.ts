import { expect, test } from "vitest";
import type { Post } from "../../lib/domain/posts";
import { candidates, changes, pickerTypes } from "./rules";

const post: Post = {
  notes: [],
  id: "a", date: "2026-01-01", createdAt: "", people: ["friend", "me"],
  type: "gym", photos: [], mine: false,
};
const other = { ...post, id: "b", people: ["friend"] };
const draft = { id: "a", people: post.people, type: post.type, once: false, photo: null };

test("offer my missing photo only on same-day tags", () => {
  const photos = [{ id: "p", by: "me", once: true, opened: false, seenBy: [] }];
  expect(candidates([other, post, { ...post, photos }, { ...post, mine: true },
    { ...post, date: "2025-12-31" }], post.date, "me")).toEqual([post]);
});

test("prefer the chosen type and exclude workouts already counting me", () => {
  const cardio = { ...other, type: "cardio" as const };
  expect(candidates([post, cardio, other], post.date, "me", draft)).toEqual([other, cardio]);
  expect(candidates([other], post.date, "me", { ...draft, people: ["me"] })).toEqual([]);
});

test("editing sends only changed fields and never clears an untouched photo", () => {
  expect(changes(post, "me", { ...draft, type: "otro" })).toEqual({ type: "otro" });
  const photo = new Blob();
  expect(changes(post, "me", { ...draft, photo })).toEqual({ photo, once: false });
});

test("respect group order and retain a disabled type only for its existing post", () => {
  const options = [{ id: "custom" }, { id: "gym" }, { id: "otro" }];
  expect(pickerTypes(options)).toEqual(["custom", "gym", "otro"]);
  expect(pickerTypes(options, "gym")).toEqual(["custom", "gym", "otro"]);
  expect(pickerTypes(options, "old")).toEqual(["custom", "gym", "otro", "old"]);
});
