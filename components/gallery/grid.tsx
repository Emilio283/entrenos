"use client";

import { useEffect, useRef, useState } from "react";
import { Thumbnail } from "@/components/news/thumbnail";
import Link from "next/link";
import { useTypes } from "@/components/group/types";
import { participants } from "@/components/group/people";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import type { OpenStory } from "@/components/news/viewer";
import { Faces } from "@/components/ui/faces";
import { nextPage, page, tileDate } from "@/lib/domain/gallery";
import type { Post } from "@/lib/domain/posts";
import s from "./gallery.module.css";

type Props = { posts: Post[]; person?: string; profile?: boolean; openStory: OpenStory; showMonth?: boolean };

export function Grid({ posts, person, profile, openStory, showMonth }: Props) {
  const { id, me, members } = useGroup();
  const { t, locale } = useText();
  const { nameOf } = useTypes();
  const [{ pages, focus }, extend] = useState({ pages: 1, focus: -1 });
  const more = useRef<HTMLButtonElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const format = tileDate(posts, locale, !!showMonth);
  const visible = page(posts, pages);
  useEffect(() => {
    if (!sentinel.current || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      const focused = document.activeElement === more.current;
      const next = nextPage(pages, visible.length, focused ? "focused" : "automatic");
      if (next) extend(next);
    }, { rootMargin: "300px" });
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [pages, visible.length, posts.length]);

  if (!posts.length) return <p>{t.gallery.empty}</p>;
  return <>
    <div className={s.grid}>
      {visible.map((post, index) => {
        const who = person || post.people[0];
        const people = participants(post.people, members);
        const name = people.find(m => m.id === who)?.name;
        const photo = post.photos.find(p => p.by === who) ?? post.photos[0];
        const type = nameOf(post.type);
        const day = format.format(new Date(post.date));
        const status = photo?.once && (photo.by === me.id
          ? photo.seenBy.length ? t.gallery.seen(photo.seenBy.length) : t.gallery.unseen
          : photo.opened ? t.post.seen : t.post.once);
        const target = { post: post.id, photo: photo?.id };
        const caption = <>{profile ? type : name} <b>{day}</b></>;
        return <div key={post.id} className={s.tile}>
          <button autoFocus={index === focus} onClick={() => openStory({ posts, start: target })}
            aria-label={[type, day, ...people.map(m => m.name), status].filter(Boolean).join(", ")}>
            {!photo?.once
              ? <Thumbnail post={post} photo={photo} />
              : <span><span className={s.secretType}>{type}</span><strong>{status}</strong></span>}
            {people.length > 1 && <span className={s.faces}><Faces people={people} /></span>}
          </button>
          {profile ? <span>{caption}</span> :
            <Link href={`/g/${encodeURIComponent(id)}/personas/${encodeURIComponent(who)}`}>{caption}</Link>}
        </div>;
      })}
    </div>
    {visible.length < posts.length && <>
      <div ref={sentinel} aria-hidden />
      <button ref={more} className={s.more} onClick={() => {
        const next = nextPage(pages, visible.length, "manual");
        if (next) extend(next);
      }}>{t.more}</button>
    </>}
  </>;
}
