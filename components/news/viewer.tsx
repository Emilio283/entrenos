"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useText } from "@/components/language";
import { Editor } from "@/components/log/editor";
import { Sheet } from "@/components/ui/sheet";
import { PhotoViewer, type PhotoViewerProps } from "@/components/viewer/photo-viewer";
import type { Post } from "@/lib/domain/posts";
import { storyPosts } from "./rules";
import { useNews } from "./use-news";

type Story = { ids: string[]; start: PhotoViewerProps["start"] };
export type OpenStory = (story: Pick<PhotoViewerProps, "posts" | "start">) => void;

export function useStories(posts: Post[], edit?: (post: Post) => void) {
  const router = useRouter();
  const { t } = useText();
  const news = useNews(posts);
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
      onEdit={onEdit} onGroups={onEdit} onClose={close} />
  );
  return { news, open, viewer, onEdit };
}
