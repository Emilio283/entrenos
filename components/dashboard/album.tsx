import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useGroup } from "@/components/group/context";
import { useTypes } from "@/components/group/types";
import { useText } from "@/components/language";
import { Button } from "@/components/ui/button";
import type { PhotoViewerProps } from "@/components/viewer/photo-viewer";
import type { Post } from "@/lib/domain/posts";
import { Media } from "./media";
import { album } from "./model";
import s from "./dashboard.module.css";

export type BrowserProps = {
  posts: Post[];
  open: (story: Pick<PhotoViewerProps, "posts" | "start">) => void;
};

export function Album({ posts, open }: BrowserProps) {
  const { members, id } = useGroup();
  const { t, locale } = useText();
  const [person, choose] = useState("");
  const [month, select] = useState("");
  const months = new Set(posts.map(post => post.date.slice(0, 7)));
  const date = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <section className={s.album}>
      <div className={s.toolbar}>
        <h2><Link href={`/g/${encodeURIComponent(id)}/galeria`}>{t.dashboard.gallery}</Link></h2>
        <select aria-label={t.dashboard.person} value={person} onChange={event => choose(event.target.value)}>
          <option value="">{t.dashboard.all}</option>
          {members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
        </select>
        <select aria-label={t.dashboard.month} value={month} onChange={event => select(event.target.value)}>
          <option value="">{t.dashboard.months}</option>
          {[...months].map(key => (
            <option key={key} value={key}>{date.format(Date.parse(key + "-01"))}</option>
          ))}
        </select>
      </div>
      <Tiles open={open} key={person + month} posts={album(posts, month, person)} person={person} />
    </section>
  );
}

const batch = 36;

function Tiles({ posts, person, open }: BrowserProps & { person: string }) {
  const { id, members } = useGroup();
  const { t, locale } = useText();
  const { nameOf } = useTypes();
  const [limit, show] = useState(batch);
  const end = useRef<HTMLDivElement>(null);
  const date = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", timeZone: "UTC" });
  const more = limit < posts.length;
  useEffect(() => {
    if (!more || !end.current || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) show(limit + batch);
    }, { rootMargin: "300px" });
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [more, limit]);
  if (!posts.length) return <p>{t.dashboard.noPhotos}</p>;
  return (
    <>
      <div className={s.tiles}>
        {posts.slice(0, limit).map(post => {
          const photo = post.photos.find(item => item.by === person) ?? post.photos[0];
          const author = members.find(member => member.id === (person || photo?.by || post.people[0]));
          const day = date.format(Date.parse(post.date));
          return (
            <div key={post.id}>
              <button className={s.thumb}
                onClick={() => open({ posts, start: { post: post.id, photo: photo?.id } })}>
                <Media type={post.type} photo={photo} />
                <span className={s.hidden}>{nameOf(post.type)} {author?.name} {day}</span>
              </button>
              {author && (
                <Link className={s.caption} href={`/g/${encodeURIComponent(id)}/personas/${encodeURIComponent(author.id)}`}>
                  <span className={s.name}>{author.name}</span>
                  <time dateTime={post.date}>{day}</time>
                </Link>
              )}
            </div>
          );
        })}
      </div>
      {more && <div ref={end}><Button kind="quiet" onClick={() => show(limit + batch)}>{t.more}</Button></div>}
    </>
  );
}
