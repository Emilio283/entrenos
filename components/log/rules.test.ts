import { expect, test } from "vitest";
import type { Post } from "../../lib/domain/posts";
import { candidates, changes, missingCompanions, pickerTypes, previewPhoto, notePreview } from "./rules";

const post: Post = {
  id: "a", date: "2026-01-01", createdAt: "", people: ["friend", "me"],
  type: "gym", notes: [], photos: [], mine: false,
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

test("only explicitly added and removed participants go into edits", () => {
  expect(changes(post, "me", { ...draft, people: ["me", "new"] }))
    .toEqual({ add: ["new"], remove: ["friend"] });
  expect(changes(post, "me", { ...draft, people: ["me", "friend"] })).toEqual({});
});

test("identify companions not included by joining or attaching", () => {
  const group = { ...draft, people: ["me", "friend", "extra"] };
  expect(missingCompanions(other, group, "me")).toEqual(["extra"]);
  expect(missingCompanions(post, group, "me")).toEqual(["extra"]);
  expect(missingCompanions(other, draft, "me")).toEqual([]);
});

test("prefer my protected cover over another photo and use type artwork only for empty posts", () => {
  const own = { id: "p", by: "me", once: true, opened: false, seenBy: [] };
  const regular = { ...own, id: "r", by: "friend", once: false };
  expect(previewPhoto([regular, own], "me")).toBe(own);
  expect(previewPhoto([own, regular], "other")).toBe(regular);
  expect(previewPhoto([own], "other")).toBe(own);
  expect(previewPhoto([], "me")).toBeUndefined();
});

test("note edits only send my changed text, including clearing it", () => {
  const shared = { ...post, notes: [{ by: "friend", text: "other" }, { by: "me", text: "mine" }] };
  expect(changes(shared, "me", { ...draft, note: "mine" })).toEqual({});
  expect(changes(shared, "me", { ...draft, note: "" })).toEqual({ note: "" });
});

test("a clipped note has one ellipsis and keeps complete emoji", () => {
  const fits = (value: string) => value.length <= 10;
  expect(notePreview("Listo. ... seguimos", fits)).toBe("Listo…");
  expect(notePreview("Listo… seguimos", value => value.length <= 8)).toBe("Listo…");
  expect(notePreview("Listo 👩🏽‍🚀 hoy", fits)).toBe("Listo…");
  expect(notePreview("Listo.", fits)).toBe("Listo.");
});
