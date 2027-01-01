import Image from "next/image";
import { useTypes } from "@/components/group/types";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { photoUrl } from "@/lib/client/workouts";
import type { Post, PostPhoto } from "@/lib/domain/posts";

export function Thumbnail({ post, photo, compact }: { post: Post; photo?: PostPhoto; compact?: boolean }) {
  const { history, me } = useGroup();
  const { t } = useText();
  const { nameOf, pictureOf } = useTypes();
  if (!photo) {
    return <Image unoptimized fill src={pictureOf(post.type)} alt={`${nameOf(post.type)} · ${t.post.empty}`} />;
  }
  const name = history.find(member => member.id === photo.by)?.name ?? "";
  if (!photo.once) {
    return <Image unoptimized fill src={photoUrl(photo.id)} alt={t.post.photo(name)} />;
  }
  const state = photo.by === me.id
    ? t.post.seenBy(history.filter(person => photo.seenBy.includes(person.id)).map(person => person.name))
    : photo.opened ? t.post.seen : t.post.once;
  return (
    <span>
      <b>{name}{!compact && <> · {nameOf(post.type)}</>}</b><br />
      {state}
    </span>
  );
}
