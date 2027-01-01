"use client";

import Link from "next/link";
import { Grid2X2 } from "lucide-react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import type { Post } from "@/lib/domain/posts";
import { firstAvailable, latestPersonal } from "./rules";
import { Thumbnail, usePhotoInfo } from "./thumbnail";
import { useStories } from "./viewer";
import styles from "./stack.module.css";

export function NewsStack({ posts, onEdit }: { posts: Post[]; onEdit?: (post: Post) => void }) {
  const { id, me } = useGroup();
  const { t } = useText();
  const { news, open, viewer } = useStories(posts, onEdit);
  const first = news[0] ?? latestPersonal(posts, me.id);
  const fallback = (
    <Link data-stack="" href={`/g/${encodeURIComponent(id)}/galeria`} className={styles.grid} aria-label={t.gallery.title}>
      <Grid2X2 size={22} strokeWidth={1.75} />
    </Link>
  );
  const items = news.length ? news : first ? [first] : [];
  const mine = !news.length ? first?.photos.find(photo => photo.by === me.id) : undefined;
  const cards = items.flatMap(post => {
    const photos = news.length ? post.photos.filter(photo => !photo.once || !photo.opened) : [];
    return (photos.length ? photos : [mine]).map(photo => ({ post, photo }));
  });
  const { label } = usePhotoInfo(cards[0]?.photo);
  const count = news.length ? cards.length : 0;
  return (
    <>
      {!first ? fallback : <button data-press="" className={styles.stack} aria-label={[count ? t.day.count(count) : t.day.mine, label].join(", ")}
        onClick={event => {
          event.currentTarget.focus({ preventScroll: true });
          open({ posts: items, start: { post: first.id, photo: news.length ? firstAvailable(first)?.id : mine?.id } });
        }}>
        <span data-stack="" className={styles.cards}>
          {cards.slice(0, 3).reverse().map(({ post, photo }) => (
            <span key={photo?.id ?? post.id} className={styles.card}>
              <Thumbnail compact fresh={count > 0} post={post} photo={photo} />
            </span>
          ))}
        </span>
        {count >= 2 && <sup aria-hidden>{count > 9 ? "9+" : count}</sup>}
      </button>}
      {viewer}
    </>
  );
}
