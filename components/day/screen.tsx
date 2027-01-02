"use client";

import { Empty } from "@/components/ui/feedback";
import { Bell } from "@/components/bell/bell";
import { Responses } from "@/components/responses/responses";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { selectedDay } from "@/lib/data";
import { ArrowLeft } from "lucide-react";
import { useGroup } from "@/components/group/context";
import s from "../group/header.module.css";
import { canGoBack } from "../gallery/back";
import { GroupTitle } from "@/components/group/header";
import { GroupHome } from "@/components/group/phone-only";
import { PeopleLink } from "@/components/group/people-link";
import { useText } from "@/components/language";
import { useStories } from "@/components/news/viewer";
import type { Post } from "@/lib/domain/posts";
import { DayNavigation } from "./date";
import { DayPost } from "./post";
import styles from "./day.module.css";

export function Day({ posts }: { posts: Post[] }) {
  const { id, today } = useGroup();
  const { t } = useText();
  const { news, open, viewer, onEdit } = useStories(posts);
  const router = useRouter();
  const date = selectedDay(useSearchParams().get("date"), today);
  function select(day: string) {
    const url = new URL(window.location.href);
    url.searchParams.set("date", day);
    window.history.replaceState(null, "", url);
  }
  const list = posts.filter(post => post.date === date);
  const root = "/g/" + encodeURIComponent(id);
  return (
    <main aria-label={t.day.title} className={styles.screen + " " + s.screen}>
      <div className={styles.top + " " + s.top}>
        <Link data-press="" className={styles.back} href={root} replace onNavigate={event => {
          if (canGoBack(window)) {
            event.preventDefault();
            router.back();
          }
        }} aria-label={t.back}>
          <ArrowLeft size={22} strokeWidth={1.75} aria-hidden />
        </Link>
        <GroupHome wide={<PeopleLink />} phone={<><GroupTitle>{t.day.title}</GroupTitle><Bell /></>} />
      </div>
      <DayNavigation date={date} select={select} />
      {!list.length && <Empty className={styles.empty}>{t.day.empty}</Empty>}
      {list.map(post => (
        <DayPost key={post.id} post={post}
          fresh={news.find(item => item.id === post.id)}
          open={photo => open({ posts: list, start: { post: post.id, photo } })}
          onEdit={() => onEdit(post)}>
          <Responses post={post} onComments={() => open({ posts: list, start: { post: post.id, comment: "" } })} />
        </DayPost>
      ))}
      <Link data-press="" href={root + "/galeria"} className={styles.gallery}>{t.day.gallery}</Link>
      {viewer}
    </main>
  );
}
