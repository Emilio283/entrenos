import { expect, it, vi } from "vitest";
import { imageWindow, imageLoader } from "./images";
import type { PostPhoto } from "@/lib/domain/posts";

const photo = (id: string, once = false): PostPhoto => ({ id, once, by: "a", opened: false, seenBy: [] });

it("loads only the current photo and its immediate public neighbors", () => {
  const photos = [photo("a"), photo("b"), photo("c", true), photo("d"), photo("e")];
  expect(imageWindow(photos, 2)).toEqual(["b", undefined, "d"]);
  expect(imageWindow(photos, 1)).toEqual(["a", "b", undefined]);
  expect(imageWindow(photos, 3)).toEqual([undefined, "d", "e"]);
});

it("reuses a preload and ignores late decodes after a faster tap", async () => {
  const slow = Promise.withResolvers<string>();
  const decode = vi.fn((id: string) => id === "b" ? slow.promise : Promise.resolve(id));
  const load = imageLoader(decode);
  const show = vi.fn();
  await load([undefined, "a", "b"], show);
  const pending = load(["a", "b", "c"], show);
  await load(["b", "c", undefined], show);
  slow.resolve("b");
  await pending;
  expect(show.mock.calls).toEqual([["a"], ["c"]]);
  expect(decode).toHaveBeenCalledTimes(3);
});
