"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useGroup } from "@/components/group/context";
import type { Post } from "@/lib/domain/posts";
import { initialRead, newsSince } from "./rules";

const visits = new Map<string, Set<string>>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function update(key: string, ids: Set<string>) {
  visits.set(key, ids);
  try {
    localStorage.setItem(key, JSON.stringify([...ids]));
  } catch {}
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
    if (!visits.has(key)) update(key, initialRead(posts, previous(key)));
  }, [key, posts]);

  function markRead(post: Post) {
    const current = visits.get(key);
    if (!current || current.has(post.id)) return;
    update(key, new Set([...current, ...(previous(key) ?? []), post.id]));
  }

  return { news: seen ? newsSince(posts, seen) : [], markRead };
}
