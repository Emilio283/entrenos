"use client";

import Link from "next/link";
import { Grid2X2 } from "lucide-react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import type { Post } from "@/lib/domain/posts";
import { firstAvailable, latestPersonal } from "./rules";
import { Thumbnail } from "./thumbnail";
import { useStories } from "./viewer";
import styles from "./stack.module.css";

export function NewsStack({ posts, onEdit }: { posts: Post[]; onEdit?: (post: Post) => void }) {
  const { id, me } = useGroup();
  const { t } = useText();
  const { news, open, viewer } = useStories(posts, onEdit);
  const first = news[0] ?? latestPersonal(posts, me.id);
  const fallback = (
    <Link href={`/g/${encodeURIComponent(id)}/galeria`} className={styles.grid} aria-label={t.gallery.title}>
      <Grid2X2 size={22} strokeWidth={1.75} />
    </Link>
  );
  const items = news.length ? news : first ? [first] : [];
  const mine = !news.length ? first?.photos.find(photo => photo.by === me.id) : undefined;
  const count = news.length ? t.day.count(news.length) : undefined;
  return (
    <>
      {!first ? fallback : <button className={styles.stack} aria-label={count ?? t.day.mine}
        onClick={() => open({ posts: items, start: { post: first.id, photo: news.length ? firstAvailable(first)?.id : mine?.id } })}>
        <span className={styles.cards}>
          {items.slice(0, 3).reverse().map(post => (
            <span key={post.id} className={styles.card}>
              <Thumbnail compact post={post} photo={news.length ? firstAvailable(post)?.photo : mine} />
            </span>
          ))}
        </span>
        {count}
      </button>}
      {viewer}
    </>
  );
}
