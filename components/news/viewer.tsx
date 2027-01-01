"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useText } from "@/components/language";
import { Editor } from "@/components/log/editor";
import { Sheet } from "@/components/ui/sheet";
import { PhotoViewer, type PhotoViewerProps } from "@/components/viewer/photo-viewer";
import type { Post } from "@/lib/domain/posts";
import { storyPosts, visibleSlide } from "./rules";
import { useNews } from "./use-news";

function Viewed({ post, read }: { post: Post; read: (post: Post) => void }) {
  const marker = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const dialog = marker.current?.closest("dialog");
    const index = post.photos.length < 2 ? 0 : Array.from(dialog?.querySelectorAll("button[aria-current]") ?? [])
      .findIndex(button => button.getAttribute("aria-current") === "true");
    if (visibleSlide(post.photos, index)) read(post);
  }, [post, read]);
  return <span hidden ref={marker} />;
}

type Story = { ids: string[]; start: PhotoViewerProps["start"] };
export type OpenStory = (story: Pick<PhotoViewerProps, "posts" | "start">) => void;

export function useStories(posts: Post[], edit?: (post: Post) => void) {
  const router = useRouter();
  const { t } = useText();
  const { news, markRead } = useNews(posts);
  const [story, setStory] = useState<Story>();
  const [editing, setEditing] = useState<string>();
  const current = posts.find(post => post.mine && post.id === editing);
  const open: OpenStory = ({ posts, start }) => setStory({ ids: posts.map(post => post.id), start });
  const onEdit = edit ?? ((post: Post) => setEditing(post.id));

  function close() {
    setStory(undefined);
    setEditing(undefined);
    router.refresh();
  }

  const viewer = current ? (
    <Sheet open kind="bottom" title={t.edit} onClose={close}>
      <Editor post={current} posts={posts} onSaved={close} onDeleted={close} onBack={close} />
    </Sheet>
  ) : story && (
    <PhotoViewer posts={storyPosts(posts, story.ids)} start={story.start}
      onEdit={onEdit} onGroups={onEdit} onClose={close}
      footer={post => <Viewed post={post} read={markRead} />} />
  );
  return { news, open, viewer, onEdit };
}
