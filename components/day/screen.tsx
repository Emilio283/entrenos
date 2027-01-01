"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useTypes } from "@/components/group/types";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { canAttach } from "@/components/news/rules";
import { Thumbnail } from "@/components/news/thumbnail";
import { useStories } from "@/components/news/viewer";
import { PostMenu } from "@/components/post/post-menu";
import { Responses } from "@/components/responses/responses";
import { Faces } from "@/components/ui/faces";
import { IconButton } from "@/components/ui/icon-button";
import { addDays } from "@/lib/data";
import type { Post } from "@/lib/domain/posts";
import { Attach } from "./attach";
import styles from "./day.module.css";

export function Day({ posts, timeZone }: { posts: Post[]; timeZone: string }) {
  const { id } = useGroup();
  const { t } = useText();
  const root = "/g/" + encodeURIComponent(id);
  return (
    <main className={styles.screen}>
      <Link className={styles.close} href={root} aria-label={t.close}>
        <X size={22} strokeWidth={1.75} aria-hidden />
      </Link>
      <DayFeed posts={posts} timeZone={timeZone} />
      <Link href={root + "/galeria"} className={styles.gallery}>{t.day.gallery}</Link>
    </main>
  );
}

function DayFeed({ posts, timeZone }: { posts: Post[]; timeZone: string }) {
  const { id, me, members, today } = useGroup();
  const { nameOf } = useTypes();
  const { t, locale } = useText();
  const { news, open, viewer, onEdit } = useStories(posts);
  const [selected, select] = useState<string>();
  const date = selected ?? today;
  const root = "/g/" + encodeURIComponent(id);
  const list = posts.filter(post => post.date === date);
  const heading = new Intl.DateTimeFormat(locale, {
    day: "numeric", month: "long", timeZone: "UTC",
    year: date.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric",
  }).format(new Date(date));
  const clock = new Intl.DateTimeFormat(locale, { timeStyle: "short", timeZone });
  const stamp = date === today ? t.today : date === addDays(today, -1) ? t.yesterday
    : new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(date));

  return (
    <section className={styles.feed}>
      <div className={styles.date}>
        <IconButton icon={ChevronLeft} label={t.day.previous} onClick={() => select(addDays(date, -1))} />
        <h2 aria-live="polite">{date === today && <>{t.today} · </>}{heading}</h2>
        <IconButton icon={ChevronRight} label={t.day.next} disabled={date >= today}
          onClick={() => select(addDays(date, 1))} />
      </div>
      {!list.length && <p className={styles.empty}>{t.day.empty}</p>}
      {list.map(post => {
        const people = post.people.flatMap(pid => members.filter(person => person.id === pid));
        const photos = post.photos.length ? post.photos : [undefined];
        const fresh = news.some(item => item.id === post.id);
        return (
          <article key={post.id}>
            <div className={styles.row}>
              <Faces people={people} />
              <div className={styles.names}>
                {people.map(person => (
                  <Link key={person.id} href={root + "/personas/" + encodeURIComponent(person.id)}>
                    {person.name}
                  </Link>
                ))}
              </div>
              <small>{nameOf(post.type)}</small>
              <PostMenu post={post} onEdit={() => onEdit(post)} />
            </div>
            <div className={styles.media}>
              <div className={styles.photos}>
                {photos.map(photo => (
                  <button key={photo?.id ?? post.id} className={styles.tile}
                    onClick={() => open({ posts: list, start: { post: post.id, photo: photo?.id } })}>
                    <Thumbnail post={post} photo={photo} />
                  </button>
                ))}
                <time dateTime={post.createdAt} className={styles.stamp}>
                  {stamp} · {clock.format(new Date(post.createdAt))}{fresh && <> · {t.day.fresh}</>}
                </time>
              </div>
              {canAttach(post, me.id) && <Attach postId={post.id} />}
            </div>
            <Responses post={post} onComments={() => open({ posts: list, start: { post: post.id, comment: "" } })} />
          </article>
        );
      })}
      {viewer}
    </section>
  );
}
