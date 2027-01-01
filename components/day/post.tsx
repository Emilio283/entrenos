"use client";

import { ParticipantNames } from "@/components/group/participant-names";
import { participants } from "@/components/group/people";
import { frames } from "@/components/viewer/story";
import { Caption } from "@/components/post/caption";
import type { ReactNode } from "react";
import { Seen } from "@/components/post/seen";
import { useGroup } from "@/components/group/context";
import { useTypes } from "@/components/group/types";
import { canAttach } from "@/components/news/rules";
import { Thumbnail } from "@/components/news/thumbnail";
import { PostMenu } from "@/components/post/post-menu";
import { Faces } from "@/components/ui/faces";
import type { Post } from "@/lib/domain/posts";
import { Attach } from "./attach";
import { FreshDot, useDates } from "./date";
import { spent } from "./media";
import s from "./day.module.css";

type Props = {
  post: Post;
  fresh: boolean;
  open: (photo?: string) => void;
  onEdit: () => void;
  desktop?: boolean;
  timeZone?: string;
  children?: ReactNode;
};

export function DayPost({ post, fresh, open, onEdit, desktop, timeZone, children }: Props) {
  const { me, history } = useGroup();
  const { nameOf } = useTypes();
  const { time } = useDates(timeZone);
  const people = participants(post.people, history);
  const type = nameOf(post.type);
  const tiles = frames(post);
  if (spent(post, me.id) && tiles.every(tile => tile.photo)) {
    return <article className={s.post} data-desktop={desktop}>
      <Seen people={people} type={type} open={() => open()} />
    </article>;
  }
  return (
    <article className={s.post} data-desktop={desktop}>
      <div className={s.row}>
        <Faces people={people} />
        <div className={s.names}><ParticipantNames people={people} /></div>
        {fresh && <FreshDot />}
        <small>{type} · <time dateTime={post.createdAt}>{time(post.createdAt)}</time></small>
        <PostMenu post={post} onEdit={onEdit} />
      </div>
      <div className={s.media}>
        <div className={s.photos}>
          {tiles.map(({ photo, note, id }) => (
            <button key={id ?? post.id} className={s.tile} data-default={!photo}
              data-private={photo?.once} onClick={() => open(id)}>
              <Thumbnail post={post} photo={photo} />
              <Caption text={note?.trim() || (!photo ? type : undefined)} large={!photo} />
            </button>
          ))}
        </div>
        {canAttach(post, me.id) && <Attach key={me.id} post={post} />}
      </div>
      {children}
    </article>
  );
}
