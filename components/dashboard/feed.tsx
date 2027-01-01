import type { ComponentType } from "react";
import Link from "next/link";
import { DayNavigation, useDates } from "@/components/day/date";
import { useGroup } from "@/components/group/context";
import { useTypes } from "@/components/group/types";
import { useText } from "@/components/language";
import type { OpenStory } from "@/components/news/viewer";
import type { Post } from "@/lib/domain/posts";
import { Thumbnail } from "@/components/news/thumbnail";
import { DayPost } from "@/components/day/post";
import s from "./dashboard.module.css";

export type Social = {
  Bell?: ComponentType;
  Responses?: ComponentType<{ post: Post; posts: Post[] }>;
};

type Props = Social & {
  list: Post[];
  news: Post[];
  day: string;
  move: (day: string) => void;
  open: OpenStory;
  edit: (post: Post) => void;
};

function Recent({ news, open }: Pick<Props, "news" | "open">) {
  const { id, history } = useGroup();
  const { t, locale } = useText();
  const { nameOf } = useTypes();
  const { stamp, time } = useDates();
  const short = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  return <div className={s.recent}>
    {news.slice(0, 3).map(post => {
      const person = history.find(member => member.id === post.people[0]);
      const photo = post.photos.find(item => item.by === person?.id) ?? post.photos[0];
      const date = (photo?.once ? short.format(new Date(post.date)) : stamp(post.date)).replace(/\.$/, "");
      const name = person && !person.left
        ? <Link href={`/g/${encodeURIComponent(id)}/personas/${encodeURIComponent(person.id)}`}>{person.name}</Link>
        : person?.name;
      return <div key={post.id} className={s.cell} data-private={photo?.once}>
        <button onClick={() => open({ posts: news, start: { post: post.id, photo: photo?.id } })}>
          {photo?.once ? <>
            <b>{nameOf(post.type)}</b>
            <time>{date}</time>
            {photo.opened ? t.post.seen : t.post.once}
          </> : <>
            <Thumbnail post={post} photo={photo} />
            <time>{date} · {time(post.createdAt)}</time>
          </>}
        </button>
        <div>{name}</div>
      </div>;
    })}
  </div>;
}

export function Feed({ list, news, day, move, open, edit, Responses }: Props) {
  const { me, timeZone } = useGroup();
  const unseen = news.filter(post => !post.people.includes(me.id));
  const { t } = useText();
  return (
    <section className={s.daily}>
      {!!unseen.length && <Recent news={unseen} open={open} />}
      <DayNavigation date={day} select={move} compact />
      {!list.length && <p>{t.day.empty}</p>}
      {list.map(post => (
        <DayPost key={post.id} post={post} desktop timeZone={timeZone}
          fresh={unseen.some(item => item.id === post.id)}
          onEdit={() => edit(post)}
          open={photo => open({ posts: list, start: { post: post.id, photo } })}>
          {Responses && <Responses post={post} posts={list} />}
        </DayPost>
      ))}
    </section>
  );
}
