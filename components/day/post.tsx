"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { EyeClosed } from "lucide-react";
import { useGroup } from "@/components/group/context";
import { useTypes } from "@/components/group/types";
import { useText } from "@/components/language";
import { canAttach } from "@/components/news/rules";
import { Thumbnail } from "@/components/news/thumbnail";
import { PostMenu } from "@/components/post/post-menu";
import { Faces } from "@/components/ui/faces";
import type { Post } from "@/lib/domain/posts";
import { Attach } from "./attach";
import { useDates } from "./date";
import { frames } from "@/components/viewer/story";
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
  const { id, me, history } = useGroup();
  const { nameOf } = useTypes();
  const { t } = useText();
  const { stamp, time } = useDates(timeZone);
  const people = post.people.flatMap(pid => history.filter(person => person.id === pid));
  const names = t.day.byline(people.map(person => person.name));
  const type = nameOf(post.type);
  const faces = <Faces people={people} />;
  if (spent(post, me.id)) {
    return (
      <article className={s.post} data-desktop={desktop}>
        <button className={s.spent} onClick={() => open()}>
          {faces}
          <b>{names.join(" ")}</b>
          <small>{type}</small>
          <EyeClosed size={22} strokeWidth={1.75} aria-label={t.post.seen} />
        </button>
      </article>
    );
  }

  const tiles = frames(post);
  const written = tiles.some(tile => tile.note?.trim() || !tile.photo);
  const timestamp = (
    <time dateTime={post.createdAt} className={written ? undefined : s.stamp}>
      {!written && <>{stamp(post.date)} · </>}{time(post.createdAt)}{fresh && !written && <> · {t.day.fresh}</>}
    </time>
  );
  return (
    <article className={s.post} data-desktop={desktop}>
      <div className={s.row}>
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
      </div>
      <div className={s.media}>
        <div className={s.photos}>
          {tiles.map(({ photo, note, id }) => (
            <button key={id ?? post.id} className={s.tile} data-default={!photo}
              data-private={photo?.once} onClick={() => open(id)}>
              <Thumbnail post={post} photo={photo} />
              {(note?.trim() || !photo) && <span className={s.caption}><span>{note?.trim() || type}</span></span>}
            </button>
          ))}
          {!written && timestamp}
          {written && fresh && <span className={s.fresh}>{t.day.fresh}</span>}
        </div>
        {canAttach(post, me.id) && <Attach key={me.id} postId={post.id} />}
      </div>
      {children}
    </article>
  );
}
