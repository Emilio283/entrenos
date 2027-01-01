import type { ComponentType } from "react";
import Link from "next/link";
import { DayNavigation, useDates } from "@/components/day/date";
import { ParticipantNames } from "@/components/group/participant-names";
import { participants } from "@/components/group/people";
import { useGroup } from "@/components/group/context";
import { useTypes } from "@/components/group/types";
import { useText } from "@/components/language";
import { Attach } from "@/components/day/attach";
import { canAttach } from "@/components/news/rules";
import type { OpenStory } from "@/components/news/viewer";
import { PostMenu } from "@/components/post/post-menu";
import { Faces } from "@/components/ui/faces";
import type { Post } from "@/lib/domain/posts";
import { Thumbnail } from "@/components/news/thumbnail";
import dayStyles from "@/components/day/day.module.css";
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
    {news.map(post => {
      const person = history.find(member => member.id === post.people[0]);
      const photo = post.photos.find(item => item.by === person?.id) ?? post.photos[0];
      const name = person && !person.left
        ? <Link href={`/g/${encodeURIComponent(id)}/personas/${encodeURIComponent(person.id)}`}>{person.name}</Link>
        : person?.name;
      return <div key={post.id} className={s.cell} data-private={photo?.once}>
        <button onClick={() => open({ posts: news, start: { post: post.id, photo: photo?.id } })}>
          {photo?.once ? <>
            <b>{nameOf(post.type)}</b>
            <time>{short.format(new Date(post.date))}</time>
            {photo.opened ? t.post.seen : t.post.once}
          </> : <>
            <Thumbnail post={post} photo={photo} />
            <time>{stamp(post.date)} · {time(post.createdAt)}</time>
          </>}
        </button>
        <div>{name}</div>
      </div>;
    })}
  </div>;
}

export function Feed({ list, news, day, move, open, edit, Responses }: Props) {
  const { history, me } = useGroup();
  const { t } = useText();
  const { nameOf } = useTypes();
  const { stamp, time } = useDates();
  return (
    <section className={s.daily}>
      {!!news.length && <Recent news={news} open={open} />}
      <DayNavigation date={day} select={move} compact />
      {!list.length && <p>{t.day.empty}</p>}
      {list.map(post => {
        const people = participants(post.people, history);
        const fresh = news.some(item => item.id === post.id);
        return <article key={post.id}>
          <div className={dayStyles.row}>
            <Faces people={people} />
            <div className={s.names}><ParticipantNames people={people} /></div>
            <small>{nameOf(post.type)}</small>
            <PostMenu post={post} onEdit={() => edit(post)} />
          </div>
          <div className={dayStyles.media}>
            <div className={dayStyles.photos}>
              {(post.photos.length ? post.photos : [undefined]).map(photo => {
                const note = photo ? post.notes.find(item => item.by === photo.by) : post.notes[0];
                return <button key={photo?.id ?? post.id} className={dayStyles.tile}
                  onClick={() => open({ posts: list, start: { post: post.id, photo: photo?.id } })}>
                  <Thumbnail post={post} photo={photo} />
                  {!photo?.once && (note || !photo) && <span className={s.caption}>{note?.text ?? nameOf(post.type)}</span>}
                </button>;
              })}
              <time className={dayStyles.stamp} dateTime={post.createdAt}>
                {stamp(day)} · {time(post.createdAt)}{fresh && <> · {t.day.fresh}</>}
              </time>
            </div>
            {canAttach(post, me.id) && <Attach postId={post.id} />}
          </div>
          {Responses && <Responses post={post} posts={list} />}
        </article>;
      })}
    </section>
  );
}
