"use client";

import Image from "next/image";
import { ImagePage, MissingImages } from "../image-retry";
import { GridProgress } from "./progress";
import { Empty } from "@/components/ui/feedback";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useText } from "@/components/language";
import { IconButton } from "@/components/ui/icon-button";
import { motion, reducedMotion } from "@/components/ui/motion";
import type { OpenStory } from "@/components/news/viewer";
import { dayRows, galleryPages, type GalleryPage } from "@/lib/domain/gallery";
import type { Post } from "@/lib/domain/posts";
import { Tile } from "./tile";
import s from "./gallery.module.css";

type Props = {
  posts: Post[];
  news: Post[];
  person?: string;
  profile: boolean;
  emptyProfile?: boolean;
  openStory: OpenStory;
  month: string;
  anchor: string | null;
  turn: (month: string, anchor: string) => void;
  children: ReactNode;
};

type Drag = { id: number; x: number; y: number; time: number; offset?: number };

export function galleryKeysBlocked() {
  return !!document.querySelector("dialog[open], [aria-haspopup=menu][aria-expanded=true]");
}

function slide(track: HTMLElement, from: number) {
  track.style.transform = "";
  const timing = motion("surface");
  if (from && timing.duration) track.animate([
    { transform: "translateX(" + from + "px)" }, { transform: "translateX(0)" },
  ], timing);
}

export function Grid({ posts, news, person, profile, emptyProfile, openStory, month, anchor, turn, children }: Props) {
  const { t, locale } = useText();
  const [missing] = useState(() => new Set<string>());
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const pending = useRef<number | null>(null);
  const [size, resize] = useState<{ width: number; height: number; desktop: boolean }>();
  useLayoutEffect(() => {
    const node = track.current!.parentElement!;
    function measure() {
      const width = node.clientWidth;
      if (!width) return;
      const desktop = window.innerWidth >= 900;
      const top = node.getBoundingClientRect().top + window.scrollY;
      const height = Math.max(desktop ? 114 : 110, Math.floor(window.innerHeight - top - 10));
      resize(prev => prev?.width === width && prev.height === height && prev.desktop === desktop
        ? prev : { width, height, desktop });
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    const album = node.parentElement!;
    if (album.previousElementSibling) observer.observe(album.previousElementSibling);
    const above = album.parentElement?.previousElementSibling;
    if (above) observer.observe(above);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  const pages = size && galleryPages(posts, month, anchor, size);
  const { newer, current, older } = pages ?? {};
  const unread = new Map(news.map(post => [post.id, post]));
  function move(page?: GalleryPage, offset = 0) {
    const node = track.current!;
    if (pending.current !== null) return;
    if (!page) {
      slide(node, offset);
      return;
    }
    pending.current = offset + (page === older ? -1 : 1) * node.offsetWidth;
    turn(page.month, page.items[page.start].id);
  }

  useLayoutEffect(() => {
    if (pending.current !== null) slide(track.current!, pending.current);
    pending.current = null;
  }, [month, anchor]);

  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey ||
        !["ArrowLeft", "ArrowRight"].includes(event.key) || galleryKeysBlocked() ||
        !(event.target instanceof Element) || event.target.closest("input,textarea,select,[contenteditable=true]")) return;
      const album = track.current!.closest("section")!;
      if (event.target !== document.body && !album.contains(event.target) &&
        !event.target.closest("[aria-haspopup=menu][aria-expanded=false]")) return;
      const rect = album.getBoundingClientRect();
      if (rect.bottom <= 0 || rect.top >= window.innerHeight) return;
      event.preventDefault();
      move(event.key === "ArrowLeft" ? older : newer);
    }
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  });

  function follow(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start || event.pointerId !== start.id) return;
    const dx = event.clientX - start.x;
    if (start.offset === undefined) {
      if (Math.max(Math.abs(dx), Math.abs(event.clientY - start.y)) < 6) return;
      if (Math.abs(dx) < Math.abs(event.clientY - start.y)) {
        drag.current = null;
        return;
      }
      track.current!.getAnimations().forEach(animation => animation.cancel());
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const node = track.current!;
    start.offset = Math.sign(dx) * Math.min(Math.abs(dx), node.offsetWidth);
    if (!reducedMotion()) {
      const offset = (dx > 0 ? older : newer) ? start.offset : dx * .13;
      node.style.transform = "translateX(" + offset + "px)";
    }
  }

  function release(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    drag.current = null;
    if (start.offset === undefined) return;
    const target = start.offset > 0 ? older : newer;
    const limit = event.timeStamp - start.time < 250 ? 32 : track.current!.offsetWidth * .19;
    const advance = event.type === "pointerup" && Math.abs(start.offset) > limit;
    move(advance ? target : undefined, target ? start.offset : start.offset * .13);
  }

  const long = new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" });
  const short = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  function leaf(page: GalleryPage | undefined, position: number) {
    if (!page) return null;
    const { items, layout } = page;
    const content = <div className={s.leaf} data-columns={layout.columns} inert={position !== 0}
      style={{ left: position * 100 + "%", "--columns": layout.columns, "--tile": layout.tile + "px",
        "--gap": layout.gap + "px", "--between": layout.between + "px" } as React.CSSProperties}>
      {!items.length && !emptyProfile && <Empty className={s.empty}>{t.gallery.empty}</Empty>}
      {dayRows(page).map(({ groups, resumed, continuous }) =>
        <div key={groups[0][0].id} className={s.line} data-continuous={continuous} data-resumed={resumed}>
          {groups.map((group, index) => {
            const date = group[0].date;
            const day = new Date(date);
            const weekday = (group.length === 1 ? short : long).format(day).replace(".", "");
            const title = weekday[0].toLocaleUpperCase(locale) + weekday.slice(1) + " " + day.getUTCDate();
            return <div className={s.block} key={date} style={{ "--span": group.length } as React.CSSProperties}>
              {!continuous && <h3 data-single={group.length === 1} data-resumed={!index && resumed}>
                <time dateTime={date}>{title}</time>
              </h3>}
              <div className={s.photos}>
                {group.map(post => <Tile key={post.id} fresh={unread.get(post.id)} post={post}
                  person={person} profile={profile} desktop={size?.desktop} day={title}
                  onOpen={photo => openStory({ posts: items, start: { post: post.id, photo } })} />)}
              </div>
            </div>;
          })}
        </div>)}
    </div>;
    return <ImagePage key={page.month + ":" + page.start} value={position === 0}>{content}</ImagePage>;
  }

  return <>
    <div className={s.bar}>
      {children}
      <div className={s.turns}>
        <IconButton icon={ChevronLeft} label={t.gallery.older} disabled={!older} onClick={() => move(older)} />
        <IconButton icon={ChevronRight} label={t.gallery.newer} disabled={!newer} onClick={() => move(newer)} />
      </div>
    </div>
    <div className={s.grid} data-grid={size || emptyProfile ? "ready" : "measuring"} style={{ height: size?.height }} onDragStart={e => e.preventDefault()}
      onPointerDown={event => {
        if (event.isPrimary && event.button === 0 && pending.current === null)
          drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
      }} onPointerMove={follow} onPointerUp={release} onPointerCancel={release}
      onLostPointerCapture={event => {
        if (event.target === event.currentTarget) release(event);
      }}>
      {emptyProfile && <div className={s.emptyProfile}>
        <Image src="/tipos/gym.jpg" alt="" width={88} height={88} unoptimized />
        <h2>{t.noWorkouts}</h2>
      </div>}
      <div className={s.track} ref={track}>
        <MissingImages value={missing}>{leaf(older, -1)}{leaf(current, 0)}{leaf(newer, 1)}</MissingImages>
      </div>
      <GridProgress />
    </div>
  </>;
}
