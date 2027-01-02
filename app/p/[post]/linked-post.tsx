"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Day } from "@/components/day/screen";
import { useGroup } from "@/components/group/context";
import { afterBack } from "@/components/ui/track-back";
import { PhotoViewer } from "@/components/viewer/photo-viewer";
import type { Post } from "@/lib/domain/posts";

export function canLeave(post: Pick<Post, "mine" | "people">, me: string) {
  return !post.mine && post.people.includes(me);
}

export function LinkedPost({ post, day }: { post: Post; day: Post[] }) {
  const router = useRouter();
  const group = useGroup();
  const home = "/g/"+encodeURIComponent(group.id)+"/hoy";
  const stays = canLeave(post, group.me.id);
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    if (!closed) return;
    if (!stays) return void afterBack(() => router.replace(home));
    const timer = window.setTimeout(() => router.replace(home + window.location.search), 6000);
    return () => window.clearTimeout(timer);
  }, [closed, home, router, stays]);

  // At once, before the page changes: an open photo would take a new place in the history, and Back would return to it.
  if (closed) return <Day posts={day} />;
  return <PhotoViewer posts={[post]} start={{ post: post.id }}
    onClose={() => setClosed(true)} />;
}
