import { Empty } from "@/components/ui/feedback";
import { Responses } from "@/components/responses/responses";
import Link from "next/link";
import { DayNavigation, useDates } from "@/components/day/date";
import { useGroup } from "@/components/group/context";
import { firstAvailable } from "@/components/news/rules";
import { useText } from "@/components/language";
import type { OpenStory } from "@/components/news/viewer";
import type { Post } from "@/lib/domain/posts";
import { Thumbnail } from "@/components/news/thumbnail";
import { DayPost } from "@/components/day/post";
import s from "./dashboard.module.css";

type Props = {
  list: Post[];
  news: Post[];
  day: string;
  latest?: string;
  move: (day: string) => void;
  open: OpenStory;
  edit: (post: Post) => void;
};

function Recent({ news, open }: Pick<Props, "news" | "open">) {
  const { id, history } = useGroup();
  const { stamp, time } = useDates();
  return <div className={s.recent}>
    {news.slice(0, 3).map(post => {
      const photo = firstAvailable(post)?.photo;
      const person = history.find(member => member.id === (photo?.by ?? post.people[0]));
      const date = stamp(post.createdAt).replace(/\.$/, "");
      const name = person && !person.left
        ? <Link href={`/g/${encodeURIComponent(id)}/personas/${encodeURIComponent(person.id)}`}>{person.name}</Link>
        : person?.name;
      return <div key={post.id} className={s.cell}>
        <button onClick={() => open({ posts: news, start: { post: post.id, photo: photo?.id } })}>
          <Thumbnail post={post} photo={photo} fresh />
          {!photo?.once && <time>{date} · {time(post.createdAt)}</time>}
        </button>
        {!photo?.once && <div>{name}</div>}
      </div>;
    })}
  </div>;
}

export function Feed({ list, news, day, latest, move, open, edit }: Props) {
  const { me, timeZone } = useGroup();
  const unseen = news.filter(post => !post.people.includes(me.id));
  const { t } = useText();
  return (
    <section className={s.daily}>
      {!!unseen.length && <Recent news={unseen} open={open} />}
      <DayNavigation date={day} latest={latest} select={move} compact />
      {!list.length && <Empty>{t.day.empty}</Empty>}
      {list.map(post => (
        <DayPost key={post.id} post={post} desktop timeZone={timeZone}
          fresh={news.find(item => item.id === post.id)}
          onEdit={() => edit(post)}
          open={photo => open({ posts: list, start: { post: post.id, photo } })}>
          <Responses post={post} onComments={() => open({ posts: list, start: { post: post.id, comment: "" } })} />
        </DayPost>
      ))}
    </section>
  );
}
