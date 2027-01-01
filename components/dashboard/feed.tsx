import type { ComponentType } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useGroup } from "@/components/group/context";
import { useTypes } from "@/components/group/types";
import { useText } from "@/components/language";
import { Attach } from "@/components/day/attach";
import { canAttach } from "@/components/news/rules";
import type { BrowserProps } from "./album";
import { PostMenu } from "@/components/post/post-menu";
import { Faces } from "@/components/ui/faces";
import { IconButton } from "@/components/ui/icon-button";
import { addDays } from "@/lib/data";
import type { Post } from "@/lib/domain/posts";
import { Media } from "./media";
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
  open: BrowserProps["open"];
  edit: (post: Post) => void;
};

export function Feed({ list, news, day, move, open, edit, Responses }: Props) {
  const { today, id, members, me } = useGroup();
  const { t, locale } = useText();
  const { nameOf } = useTypes();
  const date = new Intl.DateTimeFormat(locale, {
    day: "numeric", month: "long", timeZone: "UTC",
    year: day.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric",
  });
  const clock = new Intl.DateTimeFormat(locale, { timeStyle: "short", timeZone: "America/Montevideo" });
  return (
    <section>
      {!!news.length && (
        <div className={s.news}>
          {news.map(post => (
            <button key={post.id} className={s.thumb}
              onClick={() => open({ posts: news, start: { post: post.id } })}>
              <Media type={post.type} photo={post.photos[0]} />
              <span>{members.find(member => member.id === post.people[0])?.name}</span>
            </button>
          ))}
        </div>
      )}
      <div className={s.date}>
        <IconButton icon={ChevronLeft} label={t.dashboard.previous}
          disabled={day <= "2026-01-01"} onClick={() => move(addDays(day, -1))} />
        <h2 aria-live="polite">
          <Link href={`/g/${encodeURIComponent(id)}/hoy`}>
            {day === today && <>{t.today} · </>}{date.format(Date.parse(day))}
          </Link>
        </h2>
        <IconButton icon={ChevronRight} label={t.dashboard.next}
          disabled={day >= today} onClick={() => move(addDays(day, 1))} />
      </div>
      {!list.length && <p>{t.dashboard.empty}</p>}
      <div className={s.entries}>
        {list.map(post => {
          const people = members.filter(member => post.people.includes(member.id));
          const photo = post.photos[0];
          const show = () => open({ posts: list, start: { post: post.id } });
          return (
            <article key={post.id}>
              <div className={s.entry}>
                <button className={s.preview} onClick={show}>
                  <Media type={post.type} photo={photo} />
                  <span className={s.hidden}>{t.workout(people.map(person => person.name).join(", "))}</span>
                </button>
                <div className={s.detail}>
                  <div className={s.people}>
                    <Faces people={people} />
                    <div className={s.name}>
                      {people.map(person => (
                        <Link key={person.id} href={`/g/${encodeURIComponent(id)}/personas/${encodeURIComponent(person.id)}`}>{person.name}</Link>
                      ))}
                    </div>
                  </div>
                  <button className={s.type} onClick={show}>
                    {nameOf(post.type)} · {clock.format(new Date(post.createdAt))}
                  </button>
                </div>
                {canAttach(post, me.id) && <Attach postId={post.id} />}
                <PostMenu post={post} onEdit={() => edit(post)} />
              </div>
              {Responses && <Responses post={post} posts={list} />}
            </article>
          );
        })}
      </div>
    </section>
  );
}
