"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useGroup } from "@/components/group/context";
import { useTypes } from "@/components/group/types";
import { useText } from "@/components/language";
import { canAttach, freshPhoto } from "@/components/news/rules";
import { Thumbnail, usePhotoInfo } from "@/components/news/thumbnail";
import { PostMenu } from "@/components/post/post-menu";
import { Faces } from "@/components/ui/faces";
import type { Post, PostPhoto } from "@/lib/domain/posts";
import { Attach } from "./attach";
import { useDates } from "./date";
import { frames } from "@/components/viewer/story";
import { spent } from "./media";
import s from "./day.module.css";

type Props = {
  post: Post;
  fresh?: Post;
  open: (photo?: string) => void;
  onEdit: () => void;
  desktop?: boolean;
  timeZone?: string;
  children?: ReactNode;
};

function PrivateTile({ post, photo, fresh, open, time }: Pick<Props, "post" | "fresh" | "open"> & {
  photo: PostPhoto;
  time: string;
}) {
  const { author, state, label } = usePhotoInfo(photo);
  return (
    <button className={s.privateTile} onClick={() => open(photo.id)} aria-label={`${label}, ${time}`}>
      <span className={s.portrait}>
        <Thumbnail post={post} photo={photo} fresh={freshPhoto(fresh, photo)} />
      </span>
      <span><b>{author?.name} · {time}</b><br />{state}</span>
    </button>
  );
}

export function DayPost({ post, fresh, open, onEdit, desktop, timeZone, children }: Props) {
  const { id, me, history } = useGroup();
  const { nameOf } = useTypes();
  const { t } = useText();
  const { stamp, time } = useDates(timeZone);
  const people = post.people.flatMap(pid => history.filter(person => person.id === pid));
  const names = t.day.byline(people.map(person => person.name));
  const type = nameOf(post.type);
  const faces = <Faces people={people} />;
  const collapsed = spent(post, me.id);
  const tiles = frames(post);
  const written = tiles.some(tile => tile.note?.trim() || !tile.photo);
  const overlayTime = !written && !tiles.some(tile => tile.photo?.once);
  const timestamp = (
    <time dateTime={post.createdAt} className={overlayTime ? s.stamp : undefined}>
      {!written && <>{stamp(post.date)} · </>}{time(post.createdAt)}
    </time>
  );
  return (
    <article className={s.post} data-desktop={desktop}>
      {!collapsed && <div className={s.row}>
        {faces}
        <div className={s.names}>
          {names.map((name, index) => {
            const person = people[index];
            if (person.left || (index === 1 && people.length > 2)) return <span key={person.id}>{name}</span>;
            return <Link key={person.id} href={`/g/${encodeURIComponent(id)}/personas/${encodeURIComponent(person.id)}`}>
              {name}
            </Link>;
          })}
        </div>
        <small>{type}{written && <> · {timestamp}</>}</small>
        <PostMenu post={post} onEdit={onEdit} />
      </div>}
      <div className={s.media}>
        <div className={s.photos}>
          {tiles.map(({ photo, note, id }) => photo?.once ? (
            <PrivateTile key={id} post={post} photo={photo} fresh={fresh} open={open} time={time(post.createdAt)} />
          ) : (
            <button key={id ?? post.id} className={s.tile} data-default={!photo}
              onClick={() => open(id)}>
              <Thumbnail post={post} photo={photo} fresh={freshPhoto(fresh, photo)} />
              {(note?.trim() || !photo) && <span className={s.caption}><span>{note?.trim() || type}</span></span>}
            </button>
          ))}
          {overlayTime && timestamp}
        </div>
        {canAttach(post, me.id) && <Attach key={me.id} postId={post.id} />}
      </div>
      {!collapsed && children}
    </article>
  );
}
