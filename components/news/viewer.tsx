"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useGroup } from "@/components/group/context";
import { PhotoViewer, type PhotoViewerProps } from "@/components/viewer/photo-viewer";
import type { Post } from "@/lib/domain/posts";
import { useNews } from "./use-news";

export function useStories(posts: Post[], edit?: (post: Post) => void) {
  const router = useRouter();
  const { id } = useGroup();
  function onEdit(post: Post) {
    if (edit) return edit(post);
    router.push(`/g/${encodeURIComponent(id)}?edit=${encodeURIComponent(post.id)}`);
  }
  const news = useNews(posts);
  const [story, open] = useState<Pick<PhotoViewerProps, "posts" | "start">>();
  const viewer = story && (
    <PhotoViewer {...story} onEdit={onEdit}
      onClose={() => {
        open(undefined);
        router.refresh();
      }}
    />
  );
  return { news, open, viewer, onEdit };
}
