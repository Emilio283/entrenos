import { day } from "@/lib/text/day";
import { expect, it } from "vitest";
import type { Post } from "@/lib/domain/posts";
import { frames } from "@/components/viewer/story";
import { spent } from "./media";

const photo = { id: "p", by: "a", once: false, opened: false, seenBy: [] };
const cover = { ...photo, id: "q", by: "b", once: true };
const post: Post = {
  id: "w", type: "gym", mine: false, people: ["a", "b"],
  date: "2026-11-28", createdAt: "2026-11-28T10:00:00Z",
  photos: [photo, cover], notes: [{ by: "b", text: "private" }, { by: "a", text: " public " }],
};

it("pairs notes with their own photo and never previews a one-time note", () => {
  expect(frames(post)[0].note?.trim()).toBe("public");
  expect(frames(post)[1].note).toBeUndefined();
  expect(frames({ ...post, photos: [{ ...cover, opened: true }] })[0].note).toBeUndefined();
});

it("uses the note on a workout without photos", () => {
  expect(frames({ ...post, photos: [], notes: post.notes.slice(1) })[0].note?.trim()).toBe("public");
  expect(frames({ ...post, photos: [], notes: [] })[0].note).toBeUndefined();
});

it("collapses only fully viewed posts with no attachment slot", () => {
  const viewed = { ...cover, opened: true };
  const single = { ...post, notes: [], photos: [viewed] };
  expect(spent(single, "c")).toBe(true);
  expect(spent(single, "a")).toBe(false);
  expect(spent({ ...post, photos: [viewed, photo] }, "c")).toBe(false);
  expect(spent({ ...post, photos: [cover] }, "c")).toBe(false);
  expect(spent({ ...post, photos: [] }, "c")).toBe(false);
});

it("keeps two names and summarizes larger groups in the active language", () => {
  const names = ["Teo Sol", "Vera", "Luz"];
  expect(day.es.byline(names.slice(0, 2))).toEqual(["Teo Sol", "Vera"]);
  expect(day.es.byline(names)).toEqual(["Teo Sol", "y 2 más"]);
  expect(day.en.byline(names)).toEqual(["Teo Sol", "and 2 more"]);
});

it("keeps a standalone note beside an opened one-time photo", () => {
  const mixed = { ...post, photos: [{ ...cover, opened: true }] };
  expect(spent(mixed, "c")).toBe(false);
});
