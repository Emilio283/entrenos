"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { X } from "lucide-react";
import { useTypes } from "@/components/group/types";
import { isDesktop } from "@/components/group/phone-only";
import { useGroup } from "@/components/group/context";
import { markConsumed, useConsumed } from "@/components/news/consumed";
import { markRead } from "@/components/news/use-news";
import { photoKey, markWhenViewed, readKey, visibleSlide } from "@/components/news/rules";
import { useText } from "@/components/language";
import { pressedOutside, startPress } from "@/components/ui/press-outside";
import { PostMenu, useLeft } from "@/components/post/post-menu";
import { preloadThreads, type Threads } from "@/components/responses/use-thread";
import { PeopleRows, PhoneHeader } from "@/components/day/phone-header";
import { ColumnList, type Layer } from "@/components/responses/column-list";
import { Responses } from "@/components/responses/responses";
import { Faces } from "@/components/ui/faces";
import { IconButton } from "@/components/ui/icon-button";
import { closeForLink, useOverlayBack } from "@/components/ui/track-back";
import { useKeyboard } from "@/components/ui/use-keyboard";
import { useRefresh } from "@/components/ui/use-refresh";
import { useDates } from "@/components/day/date";
import type { Post } from "@/lib/domain/posts";
import { nextIndex } from "./movement";
import { arrive, openViewer } from "./transition";
import { Slide } from "./slide";
import { typing } from "./stage";
import { locate, navigate, refreshOnceLeft, slidesFor, type Cursor, viewerPeople } from "./story";
import { usePicture } from "./use-picture";
import { Strip } from "./strip";
import styles from "./viewer.module.css";

export type PhotoViewerProps = {
  posts: Post[];
  start: { post: string; photo?: string; comment?: string };
  onClose: () => void;
  inline?: boolean;
  onNavigate?: () => void;
  footer?: (post: Post) => ReactNode;
  onGroups?: (post: Post) => void;
  onEdit?: (post: Post) => void;
};

export function watchClose(node: HTMLDialogElement, viewport: VisualViewport) {
  function place() {
    const top = parseFloat(node.style.getPropertyValue("--visible-top"));
    node.toggleAttribute("data-pushed", top > 0 && top > parseFloat(getComputedStyle(node).getPropertyValue("--viewer-header-top")));
  }
  place();
  viewport.addEventListener("resize", place);
  viewport.addEventListener("scroll", place);
  return () => {
    viewport.removeEventListener("resize", place);
    viewport.removeEventListener("scroll", place);
  };
}

export function PhotoViewer({ posts, start, onClose, footer: extra, onEdit, onGroups, inline, onNavigate }: PhotoViewerProps) {
  const { t, locale } = useText();
  const { nameOf } = useTypes();
  const group = useGroup();
  const { id, me } = group;
  const { stamp, time } = useDates();
  const dialog = useRef<HTMLDialogElement>(null);
  const detail = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState<Cursor | null>(start);
  const direction = useRef(0);
  const slides = slidesFor(posts);
  const target = cursor ? locate(slides, cursor) : -1;
  const { frame, index, note, loading } = usePicture(slides, target);
  const slide = slides[index];
  const close = useEffectEvent(onClose);
  const consumed = useConsumed(me.id, slide?.photo?.id);
  const refresh = useRefresh();
  const [visit] = useState(() => refreshOnceLeft(refresh));
  useEffect(() => {
    visit.enter();
    return visit.leave;
  }, [visit]);
  const visiblePost = visibleSlide(slide?.photo) || consumed
    ? slide?.post : undefined;
  useEffect(() => {
    if (!visiblePost) return;
    const image = (detail.current ?? dialog.current)?.querySelector<HTMLImageElement>('span[role="status"] > img, picture > img[draggable="false"]');
    return markWhenViewed(image ?? null, () => {
      const key = readKey(visiblePost, me.id, image?.getAttribute("src") ?? undefined);
      if (key) markRead(id, me.id, key);
    });
  });

  const [threads] = useState<Threads>(() => new Map());
  const active = slide ? posts.indexOf(slide.post) : -1;
  useEffect(() => {
    preloadThreads(threads, posts, active, id);
  }, [threads, posts, active, id]);
  useOverlayBack(onClose);
  useKeyboard(dialog);

  useLayoutEffect(() => {
    const node = dialog.current;
    if (node) return openViewer(node);
  }, []);

  useLayoutEffect(() => {
    if (dialog.current && window.visualViewport) return watchClose(dialog.current, window.visualViewport);
  }, []);

  useLayoutEffect(() => {
    const node = dialog.current;
    const stage = (node ?? detail.current)?.querySelector<HTMLElement>(`.${styles.stage}`);
    if (stage && direction.current) {
      node?.querySelector(`.${styles.flight}`)?.remove();
      node?.getAnimations?.().forEach(animation => animation.cancel());
      arrive(stage, direction.current);
      direction.current = 0;
    }
    if (node && document.activeElement === document.body) node.focus({ preventScroll: true });
  }, [index, slide?.id, slide?.post.id]);

  useEffect(() => {
    if (index < 0) close();
  }, [index]);

  const [crowd, setCrowd] = useState<{ post: string; kind: "people" | "reactions"; top: number; closing?: boolean; button: HTMLElement }>();
  const restore = useRef<number>(undefined);
  const columnOf = () => (detail.current ?? dialog.current)?.querySelector(`.${styles.column}`);
  useLayoutEffect(() => {
    if (crowd || restore.current === undefined) return;
    columnOf()?.scrollTo(0, restore.current);
    restore.current = undefined;
  }, [crowd]);

  const left = useLeft(slide?.post.id);
  if (!slide || !cursor) return null;
  const go = (next: Cursor | null) => {
    setCrowd(undefined);
    setCursor(current => navigate(current, cursor, next));
  };
  const { post, photo } = slide;
  const people = viewerPeople(group, photo ? [photo.by, ...post.people.filter(id => id !== photo.by)] : post.people);
  const position = (index + 1).toLocaleString(locale);
  const total = slides.length.toLocaleString(locale);

  const leave = () => closeForLink(onNavigate ?? onClose);
  const crowded = crowd?.post === post.id;
  const layer: Layer = {
    ...(crowded ? crowd : { top: 0 }),
    toggle(kind, button) {
      if (crowded && crowd.kind === kind) setCrowd({ ...crowd, closing: !crowd.closing });
      else setCrowd({ post: post.id, kind, button, top: crowded ? crowd.top : columnOf()?.scrollTop ?? 0 });
    },
    dismiss: () => setCrowd(crowd && { ...crowd, closing: true }),
    close(back = true) {
      restore.current = back ? crowd?.top : undefined;
      setCrowd(undefined);
    },
  };

  function footer(current: Post, column: HTMLDivElement | null) {
    return <>
      {layer.kind === "people" && column && <ColumnList layer={layer} column={column}>
        <PeopleRows people={people} onNavigate={leave} />
      </ColumnList>}
      {extra?.(current)}
      <Responses post={current} full layer={layer} column={column} threads={threads} target={cursor?.comment} />
    </>;
  }

  function move(step: number) {
    const position = nextIndex(target, step, slides.length, !!cursor?.opening);
    if (position === target) return false;
    direction.current = step;
    const next = slides[position];
    go({ post: next.post.id, photo: next.id });
    return true;
  }

  function keyDown(e: KeyboardEvent<HTMLElement>) {
    if (e.defaultPrevented || !(e.target instanceof HTMLElement) || e.altKey || e.metaKey || e.ctrlKey ||
      e.target.closest('[role="menu"], [role="group"], dialog') !== e.currentTarget.closest("dialog")) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      if (typing(e.target) && !(e.target instanceof HTMLInputElement && !e.target.value &&
        e.target.matches("form[data-no-swipe] > input") && !e.nativeEvent.isComposing && isDesktop())) return;
      e.preventDefault();
      move(e.key === "ArrowLeft" ? -1 : 1);
    }
  }

  const content = <>
      <div className={styles.progress} role="status" aria-label={t.post.position(position, total)}>
        {slides.length > 20 ? `${position} / ${total}` :
          slides.map((s, i) => <i key={s.post.id + "/" + s.id} data-past={i <= index} />)}
      </div>
      <div className={styles.row}>
        <time dateTime={post.createdAt}>{stamp(post.createdAt)} · {time(post.createdAt)}</time>
        {!inline && <IconButton data-viewer-close="" label={t.close} icon={X}
          onPointerDown={e => { if (dialog.current?.hasAttribute("data-pushed")) e.preventDefault(); }}
          onClick={onClose} />}
      </div>
      <div className={styles.byline}>
        <Faces people={people} />
        <PhoneHeader key={`phone:${post.id}:${photo?.by}`} people={people} type={nameOf(post.type)}
          view={{ open: crowded && crowd.kind === "people" && !crowd.closing, toggle: button => layer.toggle("people", button), onNavigate: leave }} />
        {left.undo}
        <PostMenu key={`menu:${post.id}`} post={post} onRemoved={onClose} onLeft={left.onLeft}
          onGroups={onGroups && (() => { onClose(); onGroups(post); })}
          onEdit={onEdit && (() => { onClose(); onEdit(post); })} />
      </div>
      <Slide key={photo?.once ? photo.id : "public"} frame={frame} loading={loading} note={note} slideId={slide.id ?? post.id} post={post} photo={photo} close={onClose}
        pending={!!cursor.opening} setPending={opening => setCursor({ ...cursor, opening })}
        consumed={consumed} mark={photoId => {
          markConsumed(me.id, photoId);
          markRead(id, me.id, photoKey(photoId));
        }}
        onReveal={visit.reveal}
        move={slides.length > 1 ? move : undefined} footer={footer}>
        <Strip key={`strip:${post.id}`} post={post} active={slide.id} choose={id => {
          if (cursor.opening) return;
          const next = { post: post.id, photo: id };
          direction.current = Math.sign(locate(slides, next) - index);
          go(next);
        }} />
      </Slide>
  </>;
  if (inline) return <div className={styles.viewer} data-inline ref={detail} onKeyDown={keyDown}>{content}</div>;
  return <dialog className={styles.viewer} ref={dialog} aria-label={t.post.viewer}
    onClickCapture={e => {
      if (e.target instanceof Element && e.target.closest("a, button:not([data-viewer-close])") &&
        e.currentTarget.querySelector(`.${styles.flight}`)) {
        e.preventDefault();
        e.stopPropagation();
      }
    }}
    onPointerDownCapture={startPress}
    onClick={e => { if (pressedOutside(e)) onClose(); }}
    onCancel={e => {
      // A file window closed without a choice sends its own cancel up to here.
      if (e.target !== e.currentTarget) return;
      e.preventDefault();
      onClose();
    }} onKeyDown={keyDown}>{content}</dialog>;
}
