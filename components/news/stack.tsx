"use client";

import { useText } from "@/components/language";
import type { Post } from "@/lib/domain/posts";
import { Thumbnail, usePhotoInfo } from "./thumbnail";
import { useStories } from "./viewer";
import styles from "./stack.module.css";

export function NewsStack({ posts, onEdit }: { posts: Post[]; onEdit?: (post: Post) => void }) {
  const { t } = useText();
  const { news, open, viewer } = useStories(posts, onEdit);
  const cards = news.flatMap(post => post.photos.filter(photo => !photo.once || !photo.opened)
    .map(photo => ({ post, photo })));
  const first = cards[0];
  const { label } = usePhotoInfo(first?.photo);
  const count = cards.length;
  return (
    <>
      {first && <button data-press="" className={styles.stack} aria-label={[t.day.count(count), label].join(", ")}
        onClick={event => {
          event.currentTarget.focus({ preventScroll: true });
          open({ posts: news, start: { post: first.post.id, photo: first.photo.id } });
        }}>
        <span data-stack="" className={styles.cards}>
          {cards.slice(0, 3).reverse().map(({ post, photo }) => (
            <span key={photo.id} className={styles.card}>
              <Thumbnail compact fresh post={post} photo={photo} />
            </span>
          ))}
        </span>
        {count >= 2 && <sup aria-hidden>{count > 9 ? "9+" : count}</sup>}
      </button>}
      {viewer}
    </>
  );
}
