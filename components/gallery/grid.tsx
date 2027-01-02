"use client";

import { Empty, Loading } from "@/components/ui/feedback";
import { useEffect, useRef, useState } from "react";
import { useText } from "@/components/language";
import type { OpenStory } from "@/components/news/viewer";
import { nextPage, page, tileDate } from "@/lib/domain/gallery";
import type { Post } from "@/lib/domain/posts";
import { Tile } from "./tile";
import s from "./gallery.module.css";

type Props = {
  posts: Post[];
  news: Post[];
  person?: string;
  profile?: boolean;
  openStory: OpenStory;
  showMonth?: boolean;
  dashboard?: boolean;
};

export function Grid({ posts, news, person, profile, openStory, showMonth, dashboard }: Props) {
  const { t, locale } = useText();
  const [{ pages, focus }, extend] = useState({ pages: 1, focus: -1 });
  const [columns, resize] = useState<number | undefined>(dashboard ? 9 : undefined);
  const more = useRef<HTMLButtonElement>(null);
  const unread = new Map(news.map(post => [post.id, post]));
  const visible = page(posts, pages, columns);
  const format = tileDate(posts, locale, !!showMonth);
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
      if (!entry.isIntersecting) return;
      const next = nextPage(pages, visible.length, more.current === document.activeElement ? "focused" : "automatic");
      if (next) extend(next);
    }, { rootMargin: "300px" });
    observer.observe(more.current);
    return () => observer.disconnect();
  }, [pages, visible.length, posts.length]);

  if (!posts.length) return <Empty>{t.gallery.empty}</Empty>;
  return <div ref={grid} className={s.grid}>
    {visible.map((post, index) => <Tile fresh={unread.get(post.id)} key={post.id} autoFocus={index === focus} post={post} person={person} profile={profile}
      day={format.format(new Date(post.date))}
      onOpen={photo => openStory({ posts, start: { post: post.id, photo } })} />)}
    {visible.length < posts.length && <button ref={more} className={s.more} onClick={() => {
      const next = nextPage(pages, visible.length, "manual");
      if (next) extend(next);
    }}>{t.more}</button>}
    <Loading overlay size={26} />
  </div>;
}
