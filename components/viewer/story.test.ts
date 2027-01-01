import { expect, it } from "vitest";
import type { Post } from "@/lib/domain/posts";
import { dismiss, locate, slidesFor, access } from "./story";

const photo = { id: "a", by: "me", once: true, seenBy: [], opened: false };
const post: Post = {
  notes: [],
  id: "first", photos: [photo, { ...photo, id: "b" }], people: ["me"],
  type: "gym", date: "", createdAt: "", mine: true,
};
const slides = slidesFor([post, { ...post, id: "second", photos: [] }]);

it("keeps the caller's order including workouts without photos", () => {
  expect(slides.map(s => s.photo?.id)).toEqual(["a", "b", undefined]);
  expect(locate(slides, { post: "first", photo: "b" })).toBe(1);
  expect(locate(slides, { post: "second", photo: "missing" })).toBe(2);
  expect(locate(slides, { post: "missing" })).toBe(-1);
});

it("never loads a private photo directly or reopens a consumed one", () => {
  expect(access(photo, "me", false)).toBe("cover");
  expect(access(photo, "other", true)).toBe("seen");
  expect(access({ ...photo, opened: true }, "other", false)).toBe("seen");
  expect(access({ ...photo, once: false }, "other", false)).toBe("public");
});

it("dismisses downward pulls and quick flicks only", () => {
  expect(dismiss(12, 100, 600)).toBe(true);
  expect(dismiss(12, 60, 60)).toBe(true);
  expect(dismiss(12, 60, 300)).toBe(false);
  expect(dismiss(160, 110, 60)).toBe(false);
  expect(dismiss(0, -150, 60)).toBe(false);
});
