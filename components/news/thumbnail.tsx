import { useConsumed } from "./consumed";
import { Eye, EyeClosed } from "lucide-react";
import { Avatar } from "@/components/avatar";
import styles from "./thumbnail.module.css";
import { useTypes } from "@/components/group/types";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { WorkoutImage } from "@/components/post/workout-image";
import type { Post, PostPhoto } from "@/lib/domain/posts";

export function usePhotoInfo(photo?: PostPhoto, gallery = false) {
  const { history, me } = useGroup();
  const { t } = useText();
  const author = history.find(member => member.id === photo?.by);
  const own = photo?.by === me.id;
  const consumed = useConsumed(me.id, photo?.id);
  const seen = photo?.once && (own ? photo.seenBy.length > 0 : photo.opened || consumed);
  const state = !photo?.once ? "" : own
    ? t.post.seenBy(history.filter(person => photo.seenBy.includes(person.id)).map(person => person.name))
    : seen ? (gallery ? t.post.tileSeen : t.post.seen) : t.post.once;
  const label = photo ? [t.post.photo(author?.name ?? ""), photo.once && t.post.once,
    state !== t.post.once && state].filter(Boolean).join(", ") : undefined;
  return { author, own, seen, state, label };
}

type Props = {
  post: Post;
  photo?: PostPhoto;
  fresh?: boolean;
  compact?: boolean;
  gallery?: boolean;
};

export function Thumbnail({ post, photo, fresh = false, compact, gallery }: Props) {
  const { nameOf, pictureOf } = useTypes();
  const { author, own, seen, label } = usePhotoInfo(photo, gallery);
  const Sign = seen ? EyeClosed : Eye;
  return (
    <span className={styles.tile} data-story-post={post.id} data-story-by={photo?.by}
      onClickCapture={e => e.currentTarget.closest("button")?.focus({ preventScroll: true })}
      data-pending={photo?.once && !own && !seen} data-compact={compact} data-seen={seen}
      data-fresh={fresh && !seen} role="img" aria-label={photo ? label : nameOf(post.type)}>
      {photo?.once ? <>
        {author && <Avatar loading={compact ? "eager" : "lazy"} person={author} size={compact ? 54 : 86} />}
        <span className={styles.eye}><Sign size={compact ? 16 : 19} aria-hidden /></span>
      </> : <WorkoutImage fill indicator={gallery ? "gallery" : !compact} photo={photo?.id} fallback={pictureOf(post.type)} />}
    </span>
  );
}
