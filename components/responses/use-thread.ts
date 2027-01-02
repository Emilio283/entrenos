import { useCallback, useEffect, useState } from "react";
import { refusal, useRefusal } from "@/components/post/use-refusal";
import { requestError } from "@/lib/client/workouts";
import { useGroup } from "@/components/group/context";
import type { Post } from "@/lib/domain/posts";
import type { Summary } from "@/lib/domain/responses";

export type Threads = Map<Post, Promise<Summary | undefined>>;

function endpoint(group: string, post: string) {
  return `/api/groups/${encodeURIComponent(group)}/workouts/${encodeURIComponent(post)}/`;
}

async function read<T = Summary>(url: string, signal?: AbortSignal): Promise<T> {
  const result = await fetch(url, { signal });
  if (!result.ok) throw result;
  return result.json();
}

const batches = new Map<string, { ids: Set<string>; result: Promise<Record<string, Summary>> }>();

export async function feedSummary(group: string, me: string, post: string) {
  const key = JSON.stringify([group, me]);
  let batch = batches.get(key);
  if (!batch) {
    const ids = new Set<string>();
    const result = new Promise<void>(resolve => setTimeout(resolve, 0)).then(() => {
      batches.delete(key);
      const params = new URLSearchParams();
      ids.forEach(id => params.append("post", id));
      return read<Record<string, Summary>>(endpoint(group, post) + "comments?" + params);
    });
    batch = { ids, result };
    batches.set(key, batch);
  }
  batch.ids.add(post);
  const results = await batch.result;
  if (!Object.hasOwn(results, post)) throw new Response(null, { status: 404 });
  return results[post];
}

export function preloadThreads(threads: Threads, posts: Post[], index: number, group: string) {
  const neighbors = [posts[index - 1], posts[index + 1]];
  for (const post of threads.keys()) {
    if (post !== posts[index] && !neighbors.includes(post)) threads.delete(post);
  }
  if (index < 0) return;
  for (const post of neighbors) {
    if (!post || threads.has(post) || post.photos.some(photo => photo.once)) continue;
    threads.set(post, read(endpoint(group, post.id) + "comments").catch(() => undefined));
  }
}

export function afterReadFailure(previous: Summary | undefined, error: unknown) {
  if (error instanceof Response && [401, 403, 404].includes(error.status)) return undefined;
  return previous;
}

export async function writeResponse(url: string, method: string, body: object) {
  const send = (data: object) => fetch(url, {
    method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data)
  });
  const result = await send(body);
  if (result.status === 400 && method === "POST" && "replyTo" in body && body.replyTo) {
    return send({ ...body, replyTo: undefined });
  }
  return result;
}

export async function saveResponse(url: string, method: string, body: object, me: string, publish: (data: Summary) => void) {
  const reaction = method === "PUT";
  let result: Response | undefined;
  let summary: Summary;
  try {
    result = await writeResponse(url + (reaction ? "reaction" : "comments"), method, body);
    if (!result.ok) throw await requestError(result);
    summary = await result.json();
  } catch (error) {
    const absent = method === "DELETE" && result?.status === 404;
    if (!reaction && method !== "DELETE") throw error;
    if (result && !result.ok && result.status < 500 && !absent) throw error;
    const current = await read(url + "comments");
    publish(current);
    const saved = reaction
      ? current.reactions && "kind" in body && (current.reactions.find(r => r.by === me)?.kind ?? null) === body.kind
      : current.comments && "id" in body && !current.comments.some(note => note.id === body.id);
    if (!saved) throw error;
    return absent ? "absent" as const : true;
  }
  publish(summary);
  return true;
}

const writes = new Map<string, Promise<unknown>>();

export async function writeInOrder<T>(key: string, save: () => Promise<T>) {
  const previous = writes.get(key);
  const operation = previous ? previous.then(save, save) : save();
  writes.set(key, operation);
  try {
    return await operation;
  } finally {
    if (writes.get(key) === operation) writes.delete(key);
  }
}

export function writeFailure(method: string, error: unknown) {
  if (method === "DELETE") return "delete";
  if (method !== "POST") return "write";
  return error instanceof TypeError || navigator.onLine === false ? "offline" : "comment";
}

export function useThread(post: Post, full: boolean, threads?: Threads) {
  const { id, me } = useGroup();
  const refused = useRefusal();
  const key = JSON.stringify([id, me.id, post.id]);
  const url = endpoint(id, post.id);
  const publicPost = post.photos.some(photo => photo.once) ? undefined : post;
  const [data, setData] = useState<Summary>();
  const [failed, setFailed] = useState<"read" | "readServer" | "write" | "delete" | "comment" | "offline">();
  const [denied, setDenied] = useState<{ text: string; gone: boolean; comment: boolean }>();
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState(false);
  const retry = useCallback(() => setAttempt(n => n + 1), []);

  useEffect(() => {
    if (!full || failed !== "read") return;
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [full, failed, retry]);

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
        const summary = full
          ? (cached && await cached) ?? await read<Summary>(url + "comments", controller.signal)
          : await feedSummary(id, me.id, post.id);
        if (current === version) {
          setData(summary);
          if (full && !summary.comments) timer = window.setTimeout(refresh, 3000);
          setFailed(undefined);
        }
      } catch (error) {
        if (!controller.signal.aborted && current === version) {
          setData(previous => afterReadFailure(previous, error));
          setFailed(!full && error instanceof Response ? "readServer" : "read");
        }
      }
    }
    function receive(event: Event) {
      const change = (event as CustomEvent).detail;
      if (change.key === key) {
        version++;
        setData(change.summary);
        setFailed(undefined);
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
  }, [key, url, full, publicPost, threads, id, me.id, post.id, attempt]);

  async function write(method: string, body: object) {
    const reaction = method === "PUT";
    if (!reaction) setPending(true);
    setDenied(undefined);
    try {
      return await writeInOrder(key, () => saveResponse(url, method, body, me.id, summary => {
        window.dispatchEvent(new CustomEvent("responses", { detail: { key, summary } }));
      }));
    } catch (error) {
      const message = refused(error);
      const gone = refusal(error) !== "saveRefused";
      setDenied(message ? { text: message, gone, comment: !reaction } : undefined);
      if (message && !gone) retry();
      setFailed(message ? undefined : writeFailure(method, error));
      return false;
    } finally {
      if (!reaction) setPending(false);
    }
  }
  function forget() {
    setDenied(undefined);
    if (failed === "comment" || failed === "offline") setFailed(undefined);
  }
  return { data, failed, denied, forget, pending: pending || !!denied?.gone, write, key, retry };
}
