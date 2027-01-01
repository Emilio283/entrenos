"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useGroup } from "@/components/group/context";
import type { Post } from "@/lib/domain/posts";
import { newsSince } from "./rules";

const visits = new Map<string, Set<string>>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function update(key: string, ids: Set<string>) {
  visits.set(key, ids);
  listeners.forEach(listener => listener());
}

function previous(key: string) {
  try {
    const ids = JSON.parse(localStorage.getItem(key) ?? "null");
    return Array.isArray(ids) ? new Set<string>(ids) : null;
  } catch {
    return null;
  }
}

export function useNews(posts: Post[]) {
  const { id, me } = useGroup();
  const key = JSON.stringify(["entrenos", id, me.id]);
  const seen = useSyncExternalStore(subscribe, () => visits.get(key), () => undefined);

  useEffect(() => {
    const ids = posts.map(post => post.id);
    if (!visits.has(key)) {
      const fresh = new Set(newsSince(posts, previous(key)).map(post => post.id));
      update(key, new Set(ids.filter(id => !fresh.has(id))));
    }
    try {
      localStorage.setItem(key, JSON.stringify(ids));
    } catch {}
  }, [key, posts]);

  function markRead(post: Post) {
    const current = visits.get(key);
    if (current && !current.has(post.id)) update(key, new Set(current).add(post.id));
  }

  return { news: seen ? newsSince(posts, seen) : [], markRead };
}
