"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { useTypes } from "@/components/group/types";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { PostMenu } from "@/components/post/post-menu";
import { Responses } from "@/components/responses/responses";
import { Faces } from "@/components/ui/faces";
import { IconButton } from "@/components/ui/icon-button";
import { addDays } from "@/lib/data";
import type { Post } from "@/lib/domain/posts";
import { Slide } from "./slide";
import { typing } from "./stage";
import { locate, slidesFor } from "./story";
import { Strip } from "./strip";
import styles from "./viewer.module.css";

export type PhotoViewerProps = {
  posts: Post[];
  start: { post: string; photo?: string; comment?: string };
  onClose: () => void;
  footer?: (post: Post) => ReactNode;
  onGroups?: (post: Post) => void;
  onEdit?: (post: Post) => void;
};

export function PhotoViewer({ posts, start, onClose, footer, onEdit, onGroups }: PhotoViewerProps) {
  const { t, locale } = useText();
  const { nameOf } = useTypes();
  const { members, today } = useGroup();
  const dialog = useRef<HTMLDialogElement>(null);
  const [cursor, setCursor] = useState(start);
  const [seen, setSeen] = useState<string[]>([]);
  const slides = slidesFor(posts);
  const index = locate(slides, cursor);
  const slide = slides[index];
  const close = useEffectEvent(onClose);

  useLayoutEffect(() => {
    const node = dialog.current;
    if (!node) return;
    const previous = document.activeElement;
    node.showModal();
    return () => {
      node.close();
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    };
  }, []);

  useLayoutEffect(() => {
    const node = dialog.current;
    if (node && document.activeElement === document.body) node.focus({ preventScroll: true });
  }, [index, slide?.photo?.id]);

  useEffect(() => {
    if (index < 0) close();
  }, [index]);

  useEffect(() => {
    const key = performance.now();
    let active = true;
    function back() {
      if (history.state?.viewer === key) return;
      close();
    }
    queueMicrotask(() => {
      if (!active) return;
      history.pushState({ viewer: key }, "", location.href);
      window.addEventListener("popstate", back);
    });
    return () => {
      active = false;
      window.removeEventListener("popstate", back);
      if (history.state?.viewer === key) history.back();
    };
  }, []);

  if (!slide) return null;
  const { post, photo } = slide;
  const people = post.people.flatMap(id => members.filter(m => m.id === id));
  const day = post.date === today ? t.today : post.date === addDays(today, -1) ? t.yesterday :
    new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(post.date));
  const time = new Intl.DateTimeFormat(locale, { timeStyle: "short" }).format(new Date(post.createdAt));
  const position = (index + 1).toLocaleString(locale);
  const total = slides.length.toLocaleString(locale);

  function move(step: number) {
    const next = slides[index + step];
    if (next) setCursor({ post: next.post.id, photo: next.photo?.id });
    else if (step > 0) onClose();
  }

  return (
    <dialog className={styles.viewer} ref={dialog} aria-label={t.post.viewer}
      onCancel={e => { e.preventDefault(); onClose(); }}
      onKeyDown={e => {
        if (e.defaultPrevented || !(e.target instanceof HTMLElement) || typing(e.target) || e.altKey || e.metaKey || e.ctrlKey ||
          e.target.closest('[role="menu"], dialog') !== dialog.current) return;
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          move(e.key === "ArrowLeft" ? -1 : 1);
        }
      }}>
      <div className={styles.progress} role="status" aria-label={t.post.position(position, total)}>
        {slides.length > 20 ? `${position} / ${total}` :
          slides.map((s, i) => <i key={s.photo?.id ?? s.post.id} data-past={i <= index} />)}
      </div>
      <div className={styles.row}>
        <time dateTime={post.createdAt}>{day} · {time}</time>
        <IconButton label={t.close} icon={X} onClick={onClose} />
      </div>
      <div className={styles.byline}>
        <Faces people={people} />
        <strong>{new Intl.ListFormat(locale).format(people.map(m => m.name))}</strong>
        <small>{nameOf(post.type)}</small>
        <PostMenu post={post} onRemoved={onClose}
          onGroups={onGroups && (() => { onClose(); onGroups(post); })}
          onEdit={onEdit && (() => { onClose(); onEdit(post); })} />
      </div>
      <Slide key={photo?.id ?? post.id} post={post} photo={photo} close={onClose}
        consumed={!!photo && seen.includes(photo.id)} mark={id => setSeen(ids => [...ids, id])}
        move={move} footer={current => <>
          {footer?.(current)}
          <Responses post={current} full target={current.id === start.post ? start.comment : undefined} />
        </>}>
        <Strip post={post} active={photo?.id} choose={id => setCursor({ post: post.id, photo: id })} />
      </Slide>
    </dialog>
  );
}
