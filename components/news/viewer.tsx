"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useText } from "@/components/language";
import { Editor } from "@/components/log/editor";
import { Sheet } from "@/components/ui/sheet";
import { PhotoViewer, type PhotoViewerProps } from "@/components/viewer/photo-viewer";
import type { Post } from "@/lib/domain/posts";
import { editable, markWhenViewed, storyPosts } from "./rules";
import { useNews } from "./use-news";
import styles from "./viewer.module.css";

function Viewed({ post, read }: { post: Post; read: (post: Post, source?: string) => void }) {
  const marker = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const dialog = marker.current?.closest("dialog");
    const image = dialog?.querySelector<HTMLImageElement>('span[role="status"] > img, picture > img[draggable="false"]');
    return markWhenViewed(image ?? null, () => read(post, image?.getAttribute("src") ?? undefined));
  });
  return <span hidden ref={marker} />;
}

export type OpenStory = (story: Pick<PhotoViewerProps, "posts" | "start">) => void;
type Story = { ids: string[]; start: PhotoViewerProps["start"] };

export function useStories(posts: Post[], edit?: (post: Post) => void) {
  const router = useRouter();
  const { t } = useText();
  const { news, markRead } = useNews(posts);
  const [story, setStory] = useState<Story>();
  const [editing, setEditing] = useState<string>();
  const current = editable(posts, editing);
  const open: OpenStory = ({ posts, start }) => setStory({ ids: posts.map(post => post.id), start });
  const onEdit = edit ?? ((post: Post) => setEditing(post.id));

  function close() {
    setStory(undefined);
    setEditing(undefined);
    router.refresh();
  }

  const viewer = current ? (
    <div className={styles.editor}>
      <Sheet open kind="bottom" title={t.edit} onClose={close}>
        <Editor key={current.id} post={current} posts={posts} onSaved={close} onDeleted={close} onBack={close} />
      </Sheet>
    </div>
  ) : story && (
    <PhotoViewer posts={storyPosts(posts, story.ids)} start={story.start}
      onEdit={onEdit} onGroups={onEdit} onClose={close}
      footer={post => <Viewed post={post} read={markRead} />} />
  );
  return { news, open, viewer, onEdit };
}
