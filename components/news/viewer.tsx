"use client";

import { useState } from "react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Editor } from "@/components/log/editor";
import { Sheet, SheetSlot } from "@/components/ui/sheet";
import { useRefresh } from "@/components/ui/use-refresh";
import { PhotoViewer, type PhotoViewerProps } from "@/components/viewer/photo-viewer";
import type { Post } from "@/lib/domain/posts";
import { editable, storyPosts } from "./rules";
import { useNews } from "./use-news";
import styles from "./viewer.module.css";

export type OpenStory = (story: Pick<PhotoViewerProps, "posts" | "start">) => void;
type Story = { ids: string[]; start: PhotoViewerProps["start"] };

export function useStories(posts: Post[], edit?: (post: Post) => void) {
  const refresh = useRefresh();
  const { t } = useText();
  const { news } = useNews(posts);
  const [story, setStory] = useState<Story>();
  const [editing, setEditing] = useState<string>();
  const { me } = useGroup();
  const current = editable(posts, me.id, editing);
  const open: OpenStory = ({ posts, start }) => setStory({ ids: posts.map(post => post.id), start });
  const onEdit = edit ?? ((post: Post) => setEditing(post.id));

  function close() {
    setStory(undefined);
    setEditing(undefined);
  }

  function changed() {
    close();
    refresh();
  }

  const viewer = story && !current ? (
    <PhotoViewer posts={storyPosts(posts, story.ids)} start={story.start}
      onEdit={onEdit} onClose={close} />
  ) : !edit && (
    <SheetSlot>{current && <div className={styles.editor}>
      <Sheet open kind="bottom" title={t.edit} onClose={close}>
        <Editor key={current.id} post={current} posts={posts} onSaved={changed} onDeleted={changed} onBack={close} />
      </Sheet>
    </div>}</SheetSlot>
  );
  return { news, open, viewer, onEdit };
}
