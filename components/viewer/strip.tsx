import { EyeOff } from "lucide-react";
import { Attach } from "@/components/day/attach";
import { canAttach } from "@/components/news/rules";
import { useText } from "@/components/language";
import { useTypes } from "@/components/group/types";
import { useGroup } from "@/components/group/context";
import { WorkoutImage } from "@/components/post/workout-image";
import type { Post } from "@/lib/domain/posts";
import { viewerPeople } from "./story";
import styles from "./viewer.module.css";

type Props = { post: Post; active?: string; choose: (photo: string) => void };

export function Strip({ post, active, choose }: Props) {
  const group = useGroup();
  const { me } = group;
  const { pictureOf } = useTypes();
  const { t } = useText();
  const add = canAttach(post, me.id);
  if (!add && post.photos.length < 2) return null;

  return (
    <div className={styles.strip}>
      {post.photos.map(p => (
        <button key={p.id} type="button" aria-current={active === p.id} onClick={() => choose(p.id)}
          aria-label={t.post.photo(viewerPeople(group, [p.by])[0]?.name ?? "")}>
          {p.once ? <EyeOff size={22} strokeWidth={1.75} aria-hidden /> :
            <WorkoutImage width={46} height={46} photo={p.id} fallback={pictureOf(post.type)} />}
        </button>
      ))}
      {add && <Attach post={post} onAdded={choose} />}
    </div>
  );
}
