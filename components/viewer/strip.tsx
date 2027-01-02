import { Thumbnail } from "@/components/news/thumbnail";
import { Attach } from "@/components/day/attach";
import { canAttach } from "@/components/news/rules";
import { useGroup } from "@/components/group/context";
import type { Post } from "@/lib/domain/posts";
import styles from "./viewer.module.css";

type Props = { post: Post; active?: string; choose: (photo: string) => void };

export function Strip({ post, active, choose }: Props) {
  const { me } = useGroup();
  const add = canAttach(post, me.id);
  if (!add && post.photos.length < 2) return null;

  return (
    <div className={styles.strip}>
      {post.photos.map(p => (
        <button data-press="" key={p.id} type="button" aria-current={active === p.id} onClick={() => choose(p.id)}>
          <Thumbnail photo={p} post={post} />
        </button>
      ))}
      {add && <Attach post={post} onAdded={choose} />}
    </div>
  );
}
