"use client";

import { ParticipantNames } from "@/components/group/participant-names";
import { participants } from "@/components/group/people";
import { frames } from "@/components/viewer/story";
import { Caption } from "@/components/post/caption";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { LeaveNetworkError } from "../post/activity-retry";
import { useGroup } from "@/components/group/context";
import { useTypes } from "@/components/group/types";
import { canAttach, freshPhoto } from "@/components/news/rules";
import { Thumbnail, usePhotoInfo } from "@/components/news/thumbnail";
import { PostMenu, useLeft } from "@/components/post/post-menu";
import { Faces } from "@/components/ui/faces";
import type { Post, PostPhoto } from "@/lib/domain/posts";
import { PhoneHeader } from "./phone-header";
import { Attach } from "./attach";
import { FreshDot, useDates } from "./date";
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
      <span>{post.people.length > 1 && <><b>{author?.name}</b><br /></>}{state}</span>
    </button>
  );
}

export function needsTwoLines(row: HTMLElement) {
  row.dataset.measuring = "";
  const names = row.querySelector<HTMLElement>("." + s.names)!;
  const info = row.querySelector<HTMLElement>(":scope > small")!;
  const overflow = names.scrollWidth > names.clientWidth || info.scrollWidth > info.clientWidth;
  delete row.dataset.measuring;
  return overflow;
}

export function DayPost({ post, fresh, open, onEdit, desktop, timeZone, children }: Props) {
  const { me, history } = useGroup();
  const { nameOf } = useTypes();
  const { time } = useDates(timeZone);
  const clock = time(post.createdAt);
  const people = participants(post.people, history);
  const type = nameOf(post.type);
  const tiles = frames(post);
  const left = useLeft(post.id);
  const leaveError = useState(false);
  const row = useRef<HTMLDivElement>(null);
  const [stacked, stack] = useState(false);
  useLayoutEffect(() => {
    const node = row.current;
    if (!desktop || !node) return;
    const check = () => stack(needsTwoLines(node));
    check();
    const observer = new ResizeObserver(check);
    observer.observe(node);
    return () => observer.disconnect();
  }, [desktop, post.people, history, type, clock, fresh, left.undo]);
  return (
    <LeaveNetworkError value={leaveError}><article className={s.post} data-desktop={desktop}>
      <div ref={row} className={s.row}>
        <Faces people={people} />
        {(!desktop || stacked) && <PhoneHeader people={people} type={type} date={post.createdAt} time={clock} />}
        <div className={s.names}><ParticipantNames people={people} /></div>
        {left.undo}
        {fresh && <FreshDot />}
        <small>{type} · <time dateTime={post.createdAt}>{clock}</time></small>
        <PostMenu post={post} onEdit={onEdit} onLeft={left.onLeft} />
      </div>
      <div className={s.media}>
        <div className={s.photos}>
          {tiles.map(({ photo, note, id }) => photo?.once ? (
            <PrivateTile key={id} post={post} photo={photo} fresh={fresh} open={open} time={clock} />
          ) : (
            <button key={id ?? post.id} className={s.tile} data-default={!photo}
              onClick={() => open(id)}>
              <Thumbnail post={post} photo={photo} fresh={freshPhoto(fresh, photo)} />
              <Caption text={note || (!photo ? type : undefined)} large={!photo} />
            </button>
          ))}
        </div>
        {canAttach(post, me.id) && <Attach key={me.id} post={post} />}
      </div>
      {children}
    </article></LeaveNetworkError>
  );
}
