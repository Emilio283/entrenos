import { expect, it, vi } from "vitest";
import type { Post } from "@/lib/domain/posts";
import { preloadThreads, type Threads } from "./use-thread";

const post = (id: string, once = false): Post => ({
  id, people: ["a"], mine: false, type: "gym", date: "", createdAt: "", notes: [],
  photos: [{ id, by: "a", once, opened: false, seenBy: [] }],
});

it("preloads only adjacent public threads, never a mixed or one-time post", async () => {
  const mixed = post("mixed");
  mixed.photos.push(post("private", true).photos[0]);
  const posts = [post("first"), post("left"), post("active"), post("right"), mixed, post("once", true)];
  const threads: Threads = new Map();
  const fetcher = vi.fn(async () => Response.json({ count: 1 }));
  vi.stubGlobal("fetch", fetcher);
  try {
    preloadThreads(threads, posts, 2, "g");
    preloadThreads(threads, posts, 2, "g");
    expect([...threads.keys()]).toEqual([posts[1], posts[3]]);
    expect(fetcher).toHaveBeenCalledTimes(2);
    preloadThreads(threads, posts, 3, "g");
    expect([...threads.keys()]).toEqual([posts[3], posts[2]]);
    preloadThreads(threads, posts, 4, "g");
    expect([...threads.keys()]).toEqual([posts[3]]);
    await Promise.all(threads.values());
    expect(fetcher).toHaveBeenCalledTimes(3);
  } finally {
    vi.unstubAllGlobals();
  }
});
