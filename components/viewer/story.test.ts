import { expect, it, vi } from "vitest";
import type { Post } from "@/lib/domain/posts";
import { access, dismiss, displayedIndex, locate, navigate, refreshOnceLeft, slidesFor, storyTime, viewerPeople } from "./story";

const photo = { id: "a", by: "me", once: true, seenBy: [], opened: false };
const post: Post = {
  id: "first", notes: [], photos: [photo, { ...photo, id: "b" }], people: ["me"],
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
  expect(access(photo, "me", true)).toBe("cover");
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

it("blocks navigation while opening and ignores uploads from a previous slide", () => {
  const origin = { post: "first", photo: "a" };
  const next = { post: "second" };
  const opening = { ...origin, opening: true };
  expect(navigate(opening, opening, next)).toBe(opening);
  expect(navigate(opening, opening, null)).toBe(opening);
  expect(navigate(next, origin, { post: "first", photo: "new" })).toBe(next);
  expect(navigate(origin, origin, next)).toBe(next);
  expect(navigate(next, next, null)).toBeNull();
});

it("pairs each note with its own picture and leaves private covers blank", () => {
  const shared = { ...post, photos: [photo, { ...photo, by: "b", id: "b", once: false }],
    notes: [{ by: "me", text: "private" }, { by: "b", text: "second" }, { by: "c", text: "solo" }] };
  const slides = slidesFor([shared]);
  expect(slides.map(s => s.note)).toEqual([undefined, "second", "solo"]);
  expect(locate(slides, { post: post.id, photo: slides[2].id })).toBe(2);
});

it("matches captions by author, hides private ones and keeps text-only entries reachable", () => {
  const shared = {
    ...post,
    photos: [photo, { ...photo, id: "b", by: "b", once: false }],
    notes: [{ by: "c", text: "Solo" }, { by: "me", text: "Private" }, { by: "b", text: "Public" }],
  };
  const frames = slidesFor([shared]);
  expect(frames.map(frame => frame.note)).toEqual([undefined, "Public", "Solo"]);
  expect(locate(frames, { post: post.id, photo: "note:c" })).toBe(2);
});

it("keeps the header with the decoded frame until the requested one is ready", () => {
  const list = slidesFor([post, { ...post, id: "next", photos: [] }, { ...post, id: "last", photos: [] }]);
  expect(displayedIndex(list, 3, { post: "next" })).toBe(2);
  expect(displayedIndex(list, 3, { post: "last" })).toBe(3);
  expect(displayedIndex(list, 0, { post: "next" })).toBe(0);
  expect(displayedIndex(list, 3, { post: "removed" })).toBe(3);
});

it("uses a two-digit 24-hour Spanish clock", () => {
  expect(storyTime("es-UY", "2026-01-01T08:20:00")).toBe("08:20");
  expect(storyTime("es-UY", "2026-01-01T15:54:00")).toBe("15:54");
});

it("keeps former participants and viewers in workout order with their former status", () => {
  const me = { id: "me", name: "Ari", photo: null, joined: true };
  const former = { ...me, id: "old", name: "Paz", left: true as const };
  const group = { members: [me], history: [me, former] };
  expect(viewerPeople(group, ["old", "outside", "me"])).toEqual([former, me]);
  expect(viewerPeople(group, ["old"])[0].left).toBe(true);
  expect(viewerPeople({ members: [me] }, ["old"])).toEqual([]);
});

it("refreshes the lists once a one-time photo is opened and its viewer has closed, in either order", () => {
  const refresh = vi.fn();
  const first = refreshOnceLeft(refresh);
  first.reveal();
  expect(refresh).not.toHaveBeenCalled();
  first.leave();
  expect(refresh).toHaveBeenCalledTimes(1);
  const closedEarly = refreshOnceLeft(refresh);
  closedEarly.leave();
  expect(refresh).toHaveBeenCalledTimes(1);
  closedEarly.reveal();
  expect(refresh).toHaveBeenCalledTimes(2);
});
