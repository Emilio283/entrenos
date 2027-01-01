"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { selectedDay } from "@/lib/data";
import { X } from "lucide-react";
import { useTypes } from "@/components/group/types";
import { ParticipantNames } from "@/components/group/participant-names";
import { participants } from "@/components/group/people";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { canAttach } from "@/components/news/rules";
import { Thumbnail } from "@/components/news/thumbnail";
import { useStories } from "@/components/news/viewer";
import { PostMenu } from "@/components/post/post-menu";
import { Responses } from "@/components/responses/responses";
import { Faces } from "@/components/ui/faces";
import { DayNavigation, useDates } from "./date";
import type { Post } from "@/lib/domain/posts";
import { Attach } from "./attach";
import styles from "./day.module.css";

export function Day({ posts }: { posts: Post[] }) {
  const { id } = useGroup();
  const { t } = useText();
  const root = "/g/" + encodeURIComponent(id);
  return (
    <main className={styles.screen}>
      <Link className={styles.close} href={root} aria-label={t.close}>
        <X size={22} strokeWidth={1.75} aria-hidden />
      </Link>
      <DayFeed posts={posts} />
      <Link href={root + "/galeria"} className={styles.gallery}>{t.gallery.title}</Link>
    </main>
  );
}

function DayFeed({ posts }: { posts: Post[] }) {
  const { me, members, today } = useGroup();
  const { nameOf } = useTypes();
  const { t } = useText();
  const { news, open, viewer, onEdit } = useStories(posts);
  const date = selectedDay(useSearchParams().get("date"), today);
  function select(day: string) {
    const url = new URL(window.location.href);
    url.searchParams.set("date", day);
    window.history.replaceState(null, "", url);
  }
  const list = posts.filter(post => post.date === date);
  const { stamp, time } = useDates();

  return (
    <section className={styles.feed}>
      <DayNavigation date={date} select={select} />
      {!list.length && <p className={styles.empty}>{t.day.empty}</p>}
      {list.map(post => {
        const people = participants(post.people, members);
        const photos = post.photos.length ? post.photos : [undefined];
        const fresh = news.some(item => item.id === post.id);
        return (
          <article key={post.id}>
            <div className={styles.row}>
              <Faces people={people} />
              <div className={styles.names}>
                <ParticipantNames people={people} />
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
                  {stamp(date)} · {time(post.createdAt)}{fresh && <> · {t.day.fresh}</>}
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
