import { Responses } from "@/components/responses/responses";
import { DayNavigation, useDates } from "@/components/day/date";
import { Seen } from "@/components/post/seen";
import { frames } from "@/components/viewer/story";
import { namesOf } from "@/lib/text/names";
import { ParticipantNames } from "@/components/group/participant-names";
import { participants } from "@/components/group/people";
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

type Props = {
  list: Post[];
  news: Post[];
  day: string;
  move: (day: string) => void;
  open: OpenStory;
  edit: (post: Post) => void;
};

export function Feed({ list, news, day, move, open, edit }: Props) {
  const { members, me } = useGroup();
  const { t, locale } = useText();
  const { nameOf } = useTypes();
  const { time } = useDates();
  return (
    <section>
      <DayNavigation date={day} select={move} compact />
      {!list.length && <p>{t.day.empty}</p>}
      <div className={s.entries}>
        {list.map(post => {
          const people = participants(post.people, members);
          const slides = frames(post);
          const { photo, note, id: frame } = slides.find(s => !s.photo?.once || !s.photo.opened) ?? slides[0];
          const show = () => open({ posts: list, start: { post: post.id, photo: frame } });
          if (photo?.once && photo.opened && !canAttach(post, me.id)) {
            return <article key={post.id}><Seen people={people} type={nameOf(post.type)} open={show}/></article>;
          }
          const fresh = news.some(item => item.id === post.id);
          return (
            <article key={post.id}>
              <div className={s.entry}>
                <button className={s.preview} onClick={show}>
                  <Thumbnail compact post={post} photo={photo} />
                  <span className="sr-only">{t.workout(namesOf(people, locale))}</span>
                </button>
                <div className={s.detail}>
                  {note && <button className={s.caption} onClick={show}>{note.split("\n")[0]}</button>}
                  <div className={s.people}>
                    <Faces people={people} />
                    <div className={s.name}>
                      <ParticipantNames people={people} />
                    </div>
                  </div>
                  <button className={s.type} onClick={show}>
                    {fresh && <span className={s.dot}><span className="sr-only">{t.day.fresh} </span></span>}
                    {nameOf(post.type)} · {time(post.createdAt)}
                  </button>
                </div>
                {canAttach(post, me.id) && <Attach post={post} />}
                <PostMenu post={post} onEdit={() => edit(post)} />
              </div>
              <Responses post={post} onComments={() => open({ posts: list, start: { post: post.id, comment: "" } })} />
            </article>
          );
        })}
      </div>
    </section>
  );
}
