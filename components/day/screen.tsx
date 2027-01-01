"use client";

import Link from "next/link";
import { useState } from "react";
import { X } from "lucide-react";
import { useTypes } from "@/components/group/types";
import { Caption } from "@/components/post/caption";
import { Seen } from "@/components/post/seen";
import { frames } from "@/components/viewer/story";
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
  const { id, me, members, today } = useGroup();
  const { nameOf } = useTypes();
  const { t } = useText();
  const { news, open, viewer, onEdit } = useStories(posts);
  const [selected, select] = useState<string>();
  const date = selected ?? today;
  const root = "/g/" + encodeURIComponent(id);
  const list = posts.filter(post => post.date === date);
  const { time } = useDates();

  return (
    <section className={styles.feed}>
      <DayNavigation date={date} select={select} />
      {!list.length && <p className={styles.empty}>{t.day.empty}</p>}
      {list.map(post => {
        const people = participants(post.people, members);
        const photos = frames(post);
        if (photos.every(({ photo }) => photo?.once && photo.opened) && !canAttach(post, me.id)) {
          return <article key={post.id}><Seen people={people} type={nameOf(post.type)}
            open={() => open({ posts: list, start: { post: post.id } })}/></article>;
        }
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
              <small>{nameOf(post.type)} · {time(post.createdAt)}{fresh && <> · {t.day.fresh}</>}</small>
              <PostMenu post={post} onEdit={() => onEdit(post)} />
            </div>
            <div className={styles.media}>
              <div className={styles.photos}>
                {photos.map(({ photo, note, id }) => (
                  <button key={id ?? post.id} data-seen={photo?.once && photo.opened} className={styles.tile}
                    onClick={() => open({ posts: list, start: { post: post.id, photo: id } })}>
                    {photo?.once && photo.opened ? t.post.seen : <Thumbnail post={post} photo={photo} />}
                    <Caption text={note} large={!photo} />
                  </button>
                ))}
              </div>
              {canAttach(post, me.id) && <Attach post={post} />}
            </div>
            <Responses post={post} onComments={() => open({ posts: list, start: { post: post.id, comment: "" } })} />
          </article>
        );
      })}
      {viewer}
    </section>
  );
}
