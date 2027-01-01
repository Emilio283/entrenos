"use client";

import { Thumbnail, usePhotoInfo } from "@/components/news/thumbnail";
import { freshPhoto } from "@/components/news/rules";
import { ProfileLink } from "@/components/gallery/profile-link";
import { useGroup } from "@/components/group/context";
import { useTypes } from "@/components/group/types";
import { useText } from "@/components/language";
import type { Post } from "@/lib/domain/posts";
import s from "./tile.module.css";

type Props = {
  post: Post;
  fresh?: Post;
  person?: string;
  day: string;
  profile?: boolean;
  autoFocus?: boolean;
  onOpen: (photoId?: string) => void;
};

export function Tile({ post, fresh, person, day, profile, autoFocus, onOpen }: Props) {
  const { history } = useGroup();
  const { t } = useText();
  const { nameOf } = useTypes();
  const who = person || post.people[0];
  const author = history.find(member => member.id === who);
  const photo = post.photos.find(item => item.by === who) ?? post.photos[0];
  const type = nameOf(post.type);
  const names = history.filter(member => post.people.includes(member.id)).map(member => member.name);
  const { state, label } = usePhotoInfo(photo);
  const status = state && <span className={s.state}>
    {photo.seenBy.length > 1 ? t.gallery.seenByCount(photo.seenBy.length) : state}
  </span>;
  const caption = <>
    <span>{author?.name}</span>
    <time dateTime={post.date}>{day}</time>
    {status}
  </>;

  return <div className={profile ? s.profile : s.tile}>
    <button type="button" autoFocus={autoFocus} data-press="" onClick={event => {
      event.currentTarget.focus({ preventScroll: true });
      onOpen(photo?.id);
    }}
      aria-label={[type, day, ...names, label].filter(Boolean).join(", ")}>
      <span className={s.cover} data-gallery-post={post.id}>
        {photo ? <Thumbnail post={post} photo={photo} fresh={freshPhoto(fresh, photo)} /> : t.post.empty}
      </span>
      {profile && <><span className={s.label}>{type} · {day}</span>{status}</>}
    </button>
    {!profile && (author && !author.left
      ? <ProfileLink className={s.caption} person={who} month={post.date.slice(0,7)}>{caption}</ProfileLink>
      : <span className={s.caption}>{caption}</span>)}
  </div>;
}
