import { useEffect, useState } from "react";
import { useGroup } from "@/components/group/context";
import type { Post } from "@/lib/domain/posts";
import type { Summary } from "@/lib/domain/responses";

export type Threads = Map<Post, Promise<Summary | undefined>>;

function endpoint(group: string, post: string) {
  return `/api/groups/${encodeURIComponent(group)}/workouts/${encodeURIComponent(post)}/`;
}

async function read(url: string, signal?: AbortSignal): Promise<Summary> {
  const result = await fetch(url + "comments", { signal });
  if (!result.ok) throw new Error();
  return result.json();
}

export function preloadThreads(threads: Threads, posts: Post[], index: number, group: string) {
  const neighbors = [posts[index - 1], posts[index + 1]];
  for (const post of threads.keys()) {
    if (post !== posts[index] && !neighbors.includes(post)) threads.delete(post);
  }
  if (index < 0) return;
  for (const post of neighbors) {
    if (!post || threads.has(post) || post.photos.some(photo => photo.once)) continue;
    threads.set(post, read(endpoint(group, post.id)).catch(() => undefined));
  }
}

export function useThread(post: Post, full: boolean, threads?: Threads) {
  const { id, me } = useGroup();
  const key = JSON.stringify([id, me.id, post.id]);
  const url = endpoint(id, post.id);
  const publicPost = post.photos.some(photo => photo.once) ? undefined : post;
  const [data, setData] = useState<Summary>();
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let version = 0;
    let preload = publicPost && threads?.get(publicPost);
    if (publicPost) threads?.delete(publicPost);
    let timer: number | undefined;
    async function refresh() {
      window.clearTimeout(timer);
      const current = ++version;
      try {
        const cached = preload;
        preload = undefined;
        const summary = (cached && await cached) ?? await read(url, controller.signal);
        if (current === version) {
          setData(summary);
          if (full && !summary.comments) timer = window.setTimeout(refresh, 3000);
          setFailed(false);
        }
      } catch {
        if (!controller.signal.aborted && current === version) {
          setData(undefined);
          setFailed(true);
        }
      }
    }
    function receive(event: Event) {
      const change = (event as CustomEvent).detail;
      if (change.key === key) {
        version++;
        setData(change.summary);
        setFailed(false);
      }
    }
    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("responses", receive);
    return () => {
      version++;
      window.clearTimeout(timer);
      controller.abort();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("responses", receive);
    };
  }, [key, url, full, publicPost, threads]);

  async function write(method: string, body: object) {
    setPending(true);
    try {
      const result = await fetch(url + (method === "PUT" ? "reaction" : "comments"), {
        method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
      });
      if (!result.ok) throw new Error();
      const summary = await result.json();
      window.dispatchEvent(new CustomEvent("responses", { detail: { key, summary } }));
      return true;
    } catch {
      setFailed(true);
      return false;
    } finally {
      setPending(false);
    }
  }
  return { data, failed, pending, write, key };
}
