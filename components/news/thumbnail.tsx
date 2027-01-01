import Image from "next/image";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { photoUrl } from "@/lib/client/workouts";
import type { Post, PostPhoto } from "@/lib/domain/posts";

export function Thumbnail({ post, photo, compact }: { post: Post; photo?: PostPhoto; compact?: boolean }) {
  const { members } = useGroup();
  const { t } = useText();
  const name = members.find(member => member.id === (photo?.by ?? post.people[0]))?.name ?? "";
  if (photo && !photo.once) {
    return <Image unoptimized fill src={photoUrl(photo.id)} alt={t.day.photo(name)} />;
  }
  return (
    <span>
      {(photo || compact) && <><b>{name}{!compact && <> · {t.types[post.type]}</>}</b><br /></>}
      {!photo ? t.day.none : photo.opened ? t.day.seen : t.day.once}
    </span>
  );
}
