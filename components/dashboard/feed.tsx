import type { ComponentType } from "react";
import Link from "next/link";
import { DayNavigation, useDates } from "@/components/day/date";
import { namesOf, participants } from "@/components/group/people";
import { useGroup } from "@/components/group/context";
import { useTypes } from "@/components/group/types";
import { useText } from "@/components/language";
import { Attach } from "@/components/day/attach";
import { canAttach } from "@/components/news/rules";
import type { OpenStory } from "@/components/gallery/grid";
import { PostMenu } from "@/components/post/post-menu";
import { Faces } from "@/components/ui/faces";
import type { Post } from "@/lib/domain/posts";
import { Thumbnail } from "@/components/news/thumbnail";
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

export function Feed({ list, news, day, move, open, edit, Responses }: Props) {
  const { id, members, me } = useGroup();
  const { t, locale } = useText();
  const { nameOf } = useTypes();
  const { time } = useDates();
  return (
    <section>
      {!!news.length && (
        <div className={s.news}>
          {news.map(post => (
            <button key={post.id} className={s.thumb}
              onClick={() => open({ posts: news, start: { post: post.id } })}>
              <Thumbnail compact post={post} photo={post.photos[0]} />
              <span>{members.find(member => member.id === post.people[0])?.name}</span>
            </button>
          ))}
        </div>
      )}
      <DayNavigation date={day} select={move} compact />
      {!list.length && <p>{t.day.empty}</p>}
      <div className={s.entries}>
        {list.map(post => {
          const people = participants(post.people, members);
          const photo = post.photos[0];
          const show = () => open({ posts: list, start: { post: post.id } });
          return (
            <article key={post.id}>
              <div className={s.entry}>
                <button className={s.preview} onClick={show}>
                  <Thumbnail compact post={post} photo={photo} />
                  <span className="sr-only">{t.workout(namesOf(people, locale))}</span>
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
                    {nameOf(post.type)} · {time(post.createdAt)}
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
