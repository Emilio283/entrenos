import Image from "next/image";
import { useTypes } from "@/components/group/types";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { photoUrl } from "@/lib/client/workouts";
import type { Post, PostPhoto } from "@/lib/domain/posts";

export function Thumbnail({ post, photo, compact }: { post: Post; photo?: PostPhoto; compact?: boolean }) {
  const { members } = useGroup();
  const { t } = useText();
  const { nameOf, pictureOf } = useTypes();
  if (!photo) {
    return <Image unoptimized fill src={pictureOf(post.type)} alt={`${nameOf(post.type)} · ${t.post.empty}`} />;
  }
  const name = members.find(member => member.id === photo.by)?.name ?? "";
  if (!photo.once) {
    return <Image unoptimized fill src={photoUrl(photo.id)} alt={t.post.photo(name)} />;
  }
  return (
    <span>
      <b>{name}{!compact && <> · {nameOf(post.type)}</>}</b><br />
      {photo.opened ? t.post.seen : t.post.once}
    </span>
  );
}
