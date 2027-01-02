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
  desktop?: boolean;
  onOpen: (photoId?: string) => void;
};

export function Tile({ post, fresh, person, day, profile, desktop, onOpen }: Props) {
  const { history, me } = useGroup();
  const { t } = useText();
  const { nameOf } = useTypes();
  const who = person || post.people[0];
  const author = history.find(member => member.id === who);
  const photo = post.photos.find(item => item.by === who) ?? post.photos[0];
  const type = nameOf(post.type);
  const names = profile ? [] : history.filter(member => post.people.includes(member.id)).map(member => member.name);
  const { state, label } = usePhotoInfo(photo, true);
  const summary = state && photo.seenBy.length > (profile && photo.by === me.id ? 0 : 1)
    ? t.gallery.seenByCount(photo.seenBy.length) : state;
  const status = summary && <span className={s.state}>{summary}</span>;
  const link = desktop && !profile && author && !author.left;
  const caption = <><span>{profile ? type : author?.name}</span>{status}</>;

  return <div className={profile ? s.profile : s.tile}>
    <button type="button" data-press="" onClick={event => {
      event.currentTarget.focus({ preventScroll: true });
      onOpen(photo?.id);
    }}
      aria-label={[type, day, ...names, profile ? summary : label].filter(Boolean).join(", ")}>
      <span className={s.cover} aria-hidden={profile || undefined} data-gallery-post={post.id}>
        <Thumbnail gallery post={post} photo={photo} fresh={!!photo && freshPhoto(fresh, photo)} />
      </span>
      {!link && <span data-caption="" className={s.caption}>{caption}</span>}
    </button>
    {link && <ProfileLink data-caption="" className={s.caption} person={who} month={post.date.slice(0,7)}>{caption}</ProfileLink>}
  </div>;
}
