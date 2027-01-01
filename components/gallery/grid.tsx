"use client";

import { useEffect, useRef, useState } from "react";
import { useText } from "@/components/language";
import type { useStories } from "@/components/news/viewer";
import { page } from "@/lib/domain/gallery";
import type { Post } from "@/lib/domain/posts";
import { Tile } from "./tile";
import s from "./gallery.module.css";

export type OpenStory = ReturnType<typeof useStories>["open"];
type Props = {
  posts: Post[];
  person?: string;
  profile?: boolean;
  openStory: OpenStory;
  showMonth?: boolean;
  dashboard?: boolean;
};

export function Grid({ posts, person, profile, openStory, showMonth, dashboard }: Props) {
  const { t, locale } = useText();
  const [{ pages, focus }, extend] = useState({ pages: 1, focus: -1 });
  const [columns, resize] = useState<number | undefined>(dashboard ? 9 : undefined);
  const more = useRef<HTMLButtonElement>(null);
  const visible = page(posts, pages, columns);
  const multiple = showMonth && posts[0]?.date.slice(0,4) !== posts.at(-1)?.date.slice(0,4);
  const format = new Intl.DateTimeFormat(locale, {
    timeZone: "UTC", day: "numeric", month: showMonth ? "short" : undefined,
    year: multiple ? "numeric" : undefined,
  });
  const grid = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = grid.current;
    if (!dashboard || !node || !window.ResizeObserver) return;
    const observer = new ResizeObserver(() => {
      resize(getComputedStyle(node).gridTemplateColumns.split(" ").length);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [dashboard, posts.length]);

  useEffect(() => {
    if (!more.current || !window.IntersectionObserver) return;
    const node = grid.current;
    if (node) node.dataset.auto = "true";
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && more.current !== document.activeElement) {
        extend({ pages: pages + 1, focus: -1 });
      }
    });
    observer.observe(more.current);
    return () => observer.disconnect();
  }, [pages, visible.length, posts.length]);

  if (!posts.length) return <p>{t.gallery.empty}</p>;
  return <div ref={grid} className={s.grid}>
    {visible.map((post, index) => <Tile key={post.id} autoFocus={index === focus} post={post} person={person} profile={profile}
      day={format.format(new Date(post.date))}
      onOpen={photo => openStory({ posts, start: { post: post.id, photo } })} />)}
    {visible.length < posts.length && <button ref={more} className={s.more} onClick={() => {
      extend({ pages: pages + 1, focus: visible.length });
    }}>{t.more}</button>}
  </div>;
}
