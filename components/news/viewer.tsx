"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useGroup } from "@/components/group/context";
import { PhotoViewer, type PhotoViewerProps } from "@/components/viewer/photo-viewer";
import type { Post } from "@/lib/domain/posts";
import { useNews } from "./use-news";

function Viewed({ post, read }: { post: Post; read: (post: Post) => void }) {
  useEffect(() => {
    if (!post.photos.length || post.photos.some(photo => !photo.once || photo.opened)) read(post);
  }, [post, read]);
  return null;
}

export function useStories(posts: Post[], edit?: (post: Post) => void) {
  const router = useRouter();
  const { id } = useGroup();
  function onEdit(post: Post) {
    if (edit) return edit(post);
    router.push(`/g/${encodeURIComponent(id)}?edit=${encodeURIComponent(post.id)}`);
  }
  const { news, markRead } = useNews(posts);
  const [story, open] = useState<Pick<PhotoViewerProps, "posts" | "start">>();
  const viewer = story && (
    <PhotoViewer {...story} onEdit={onEdit} footer={post => <Viewed post={post} read={markRead} />}
      onClose={() => {
        open(undefined);
        router.refresh();
      }}
    />
  );
  return { news, open, viewer, onEdit };
}
