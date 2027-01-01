"use client";

import { Eye } from "lucide-react";
import Image from "next/image";
import { ProfileLink } from "@/components/gallery/profile-link";
import { useGroup } from "@/components/group/context";
import { useTypes } from "@/components/group/types";
import { useText } from "@/components/language";
import { photoUrl } from "@/lib/client/workouts";
import type { Post } from "@/lib/domain/posts";
import s from "./tile.module.css";

type Props = {
  post: Post;
  person?: string;
  day: string;
  profile?: boolean;
  autoFocus?: boolean;
  onOpen: (photoId?: string) => void;
};

export function Tile({ post, person, day, profile, autoFocus, onOpen }: Props) {
  const { me, history } = useGroup();
  const { t } = useText();
  const { nameOf } = useTypes();
  const who = person || post.people[0];
  const author = history.find(member => member.id === who);
  const photo = post.photos.find(item => item.by === who) ?? post.photos[0];
  const type = nameOf(post.type);
  const names = history.filter(member => post.people.includes(member.id)).map(member => member.name);
  const status = !photo ? t.post.empty : !photo.once ? "" :
    photo.by === me.id ? t.post.seenBy(history.filter(m => photo.seenBy.includes(m.id)).map(m => m.name))
      : photo.opened ? t.post.seen : t.post.once;
  const caption = <><span>{author?.name}</span><time dateTime={post.date}>{day}</time></>;

  return <div className={profile ? s.profile : s.tile}>
    <button type="button" autoFocus={autoFocus} onClick={() => onOpen(photo?.id)}
      aria-label={[type, day, ...names, status].filter(Boolean).join(", ")}>
      <span className={s.cover}>
        {photo && !photo.once
          ? <Image unoptimized fill src={photoUrl(photo.id)} alt="" />
          : <>{photo && <Eye aria-hidden size={22} strokeWidth={1.75} />}{status}</>}
      </span>
      {profile && <span className={s.label}>{type} · {day}</span>}
    </button>
    {!profile && (author && !author.left
      ? <ProfileLink className={s.caption} person={who} month={post.date.slice(0,7)}>{caption}</ProfileLink>
      : <span className={s.caption}>{caption}</span>)}
  </div>;
}
