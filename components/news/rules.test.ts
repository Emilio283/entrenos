import { expect, it, vi } from "vitest";
import { markRead } from "./use-news";
import type { Post } from "@/lib/domain/posts";
import { visibleSlide, markWhenViewed, canAttach, editable, firstAvailable, storyPosts, initialRead, latestPersonal, newsSince } from "./rules";

const tagged: Post = {
  id: "tag", people: ["a", "b"], mine: false, type: "gym",
  date: "2026-12-31", createdAt: "2026-12-31T15:00:00Z",
  notes: [], photos: [{ id: "photo", by: "a", once: true, opened: false, seenBy: [] }],
};
const own = { ...tagged, id: "own", mine: true, photos: [] };

it("keeps tagged participants out of the news stack", () => {
  const old = { ...tagged, id: "old" };
  expect(newsSince([own, tagged, old], new Set(["old"]), "b")).toEqual([]);
  expect(newsSince([own, tagged, old], new Set(["old"]), "c")).toEqual([tagged]);
});

it("limits the first visit to the latest three other workouts", () => {
  const posts = [own, tagged, tagged, tagged, tagged];
  expect(newsSince(posts, null, "c")).toEqual([tagged, tagged, tagged]);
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

it("keeps unopened news on reload without bringing back older posts", () => {
  const posts = ["1", "2", "3", "4"].map(id => ({ ...tagged, id }));
  const read = initialRead(posts, null, "c");
  expect(newsSince(posts, read, "c")).toEqual(posts.slice(0, 3));
  read.add("2");
  const restored = initialRead(posts, new Set([...read]), "c");
  expect(newsSince(posts, restored, "c")).toEqual([posts[0], posts[2]]);
});

it("counts only the active slide of a mixed post", () => {
  const [cover] = tagged.photos;
  const ordinary = { ...cover, id: "other", once: false };
  expect(visibleSlide(cover)).toBe(false);
  expect(visibleSlide(ordinary)).toBe(true);
  expect(visibleSlide({ ...cover, opened: true })).toBe(true);
  expect(visibleSlide()).toBe(true);
});

it("records a bell visit in the originating group before its stack mounts", () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) });
  try {
    markRead("other", "c", tagged.id);
    const read = new Set<string>(JSON.parse(storage.get(JSON.stringify(["entrenos", "other", "c"]))!));
    expect(newsSince([tagged], read, "c")).toEqual([]);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("only edits a current workout owned by the viewer", () => {
  expect(editable([tagged, own], tagged.id)).toBeUndefined();
  expect(editable([own], own.id)).toBe(own);
  expect(editable([], own.id)).toBeUndefined();
});

it("keeps the order but resolves new photos and drops removed posts on refresh", () => {
  const updated = { ...own, photos: tagged.photos };
  expect(storyPosts([tagged, updated], [own.id, "deleted", tagged.id])).toEqual([updated, tagged]);
});

it("skips consumed posts before the first three and starts on remaining media", () => {
  const opened = { ...tagged.photos[0], opened: true };
  const spent = { ...tagged, id: "spent", photos: [opened] };
  const mixed = { ...tagged, photos: [opened, { ...opened, id: "public", once: false }] };
  const noted = { ...spent, id: "note", notes: [{ by: "b", text: "hi" }] };
  expect(newsSince([spent, mixed, noted, tagged], null, "c")).toEqual([mixed, noted, tagged]);
  expect(firstAvailable(mixed)?.id).toBe("public");
  expect(firstAvailable(noted)?.id).toBe("note:b");
  expect(firstAvailable(tagged)?.id).toBe("photo");
});

it("keeps a revealed one-time post in the open story while the shared stack advances", () => {
  const next = { ...tagged, id: "next", date: "2026-12-30", photos: [] };
  const posts = [tagged, next];
  const seen = initialRead(posts, null, "c");
  const order = newsSince(posts, seen, "c").map(post => post.id);
  const revealed = { ...tagged, photos: [{ ...tagged.photos[0], opened: true }] };
  const refreshed = [revealed, next];
  expect(newsSince(refreshed, seen, "c")).toEqual([next]);
  expect(storyPosts(refreshed, order)).toEqual([revealed, next]);
});

it("marks only the displayed image, ignoring covers, failed loads and abandoned slides", () => {
  const read = new Set<string>();
  const image = Object.assign(new EventTarget(), { complete: false, naturalWidth: 0 });
  const leave = markWhenViewed(image, () => read.add("abandoned"));
  leave();
  markWhenViewed(null, () => read.add("cover"));
  markWhenViewed(Object.assign(new EventTarget(), { complete: true, naturalWidth: 0 }), () => read.add("failed"));
  markWhenViewed(image, () => read.add("shown"));
  expect(read.size).toBe(0);
  image.naturalWidth = 390;
  image.dispatchEvent(new Event("load"));
  image.complete = true;
  markWhenViewed(image, () => read.add("decoded"));
  expect([...read]).toEqual(["shown", "decoded"]);
});
