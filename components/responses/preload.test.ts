import { expect, it, vi } from "vitest";
import type { Post } from "@/lib/domain/posts";
import { afterReadFailure, feedSummary, preloadThreads, type Threads } from "./use-thread";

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

it("groups simultaneous feed reads per account and group without caching across refreshes", async () => {
  const fetcher = vi.fn(async (url: string) => Response.json(Object.fromEntries(
    new URL(url, "https://example.test").searchParams.getAll("post").map(id => [id, { count: Number(id) }])
  )));
  vi.stubGlobal("fetch", fetcher);
  try {
    const reads = Array.from({ length: 12 }, (_, i) => feedSummary("g", "a", String(i)));
    expect((await Promise.all(reads)).map(item => item.count)).toEqual(Array.from({ length: 12 }, (_, i) => i));
    expect(fetcher).toHaveBeenCalledTimes(1);
    await Promise.all([feedSummary("g", "a", "1"), feedSummary("h", "a", "1"), feedSummary("g", "b", "1")]);
    expect(fetcher).toHaveBeenCalledTimes(4);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("retains the thread on transient failures but clears it on loss of access", () => {
  const thread = { count: 0, comments: [], reactions: [] };
  expect(afterReadFailure(thread, new TypeError())).toBe(thread);
  expect(afterReadFailure(thread, new Response(null, { status: 503 }))).toBe(thread);
  for (const status of [401, 403, 404])
    expect(afterReadFailure(thread, new Response(null, { status }))).toBeUndefined();
});
