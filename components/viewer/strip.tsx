import { EyeOff } from "lucide-react";
import { Attach } from "@/components/day/attach";
import { canAttach } from "@/components/news/rules";
import { usePhotoInfo } from "@/components/news/thumbnail";
import { useTypes } from "@/components/group/types";
import { useGroup } from "@/components/group/context";
import { WorkoutImage } from "@/components/post/workout-image";
import type { Post, PostPhoto } from "@/lib/domain/posts";
import styles from "./viewer.module.css";

type Props = { post: Post; seen: string[]; active?: string; choose: (photo: string) => void };

function Thumbnail({ photo, active, choose, type }: Pick<Props, "active" | "choose"> & { photo: PostPhoto; type: Post["type"] }) {
  const { label } = usePhotoInfo(photo);
  const { pictureOf } = useTypes();
  return <button type="button" aria-current={active === photo.id} onClick={() => choose(photo.id)} aria-label={label}>
    {photo.once ? <EyeOff size={22} strokeWidth={1.75} aria-hidden /> :
      <WorkoutImage width={46} height={46} photo={photo.id} fallback={pictureOf(type)} />}
  </button>;
}

export function Strip({ post, active, choose, seen }: Props) {
  const { me } = useGroup();
  const add = canAttach(post, me.id);
  if (!add && post.photos.length < 2) return null;

  return (
    <div className={styles.strip}>
      {post.photos.map(p => <Thumbnail key={p.id} type={post.type} active={active} choose={choose}
        photo={seen.includes(p.id) ? { ...p, opened: true } : p} />)}
      {add && <Attach post={post} onAdded={choose} />}
    </div>
  );
}
