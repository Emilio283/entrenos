import { Eye, EyeClosed } from "lucide-react";
import { Avatar } from "@/components/avatar";
import styles from "./thumbnail.module.css";
import Image from "next/image";
import { useTypes } from "@/components/group/types";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { photoUrl } from "@/lib/client/workouts";
import type { Post, PostPhoto } from "@/lib/domain/posts";

export function usePhotoInfo(photo?: PostPhoto) {
  const { history, me } = useGroup();
  const { t } = useText();
  const author = history.find(member => member.id === photo?.by);
  const own = photo?.by === me.id;
  const seen = photo?.once && (own ? photo.seenBy.length > 0 : photo.opened);
  const state = !photo?.once ? "" : own
    ? t.post.seenBy(history.filter(person => photo.seenBy.includes(person.id)).map(person => person.name))
    : seen ? t.post.seen : t.post.once;
  const label = photo ? [t.post.photo(author?.name ?? ""), photo.once && t.post.once,
    state !== t.post.once && state].filter(Boolean).join(", ") : t.post.empty;
  return { author, seen, state, label };
}

type Props = {
  post: Post;
  photo?: PostPhoto;
  fresh?: boolean;
  compact?: boolean;
};

export function Thumbnail({ post, photo, fresh = false, compact }: Props) {
  const { nameOf, pictureOf } = useTypes();
  const { author, seen, label } = usePhotoInfo(photo);
  const Sign = seen ? EyeClosed : Eye;
  return (
    <span className={styles.tile} data-compact={compact} data-seen={seen}
      data-fresh={fresh && !seen} role="img" aria-label={photo ? label : `${nameOf(post.type)} · ${label}`}>
      {photo?.once ? <>
        {author && <Avatar loading={compact ? "eager" : "lazy"} person={author} size={compact ? 54 : 86} />}
        <span className={styles.eye}><Sign size={compact ? 16 : 19} aria-hidden /></span>
      </> : <Image unoptimized loading="lazy" fill src={photo ? photoUrl(photo.id) : pictureOf(post.type)} alt="" />}
    </span>
  );
}
