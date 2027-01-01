"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTypes } from "@/components/group/types";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { PhotoViewer, type PhotoViewerProps } from "@/components/viewer/photo-viewer";
import { Faces } from "@/components/ui/faces";
import { photoUrl } from "@/lib/client/workouts";
import { page } from "@/lib/domain/gallery";
import type { Post } from "@/lib/domain/posts";
import s from "./gallery.module.css";

type Props = { posts: Post[]; person?: string; profile?: boolean };

export function Grid({ posts, person, profile }: Props) {
  const { id, me, members } = useGroup();
  const { t, locale } = useText();
  const { nameOf, pictureOf } = useTypes();
  const router = useRouter();
  const [pages, extend] = useState(1);
  const [start, open] = useState<PhotoViewerProps["start"]>();
  const more = useRef<HTMLButtonElement>(null);
  const visible = page(posts, pages);
  useEffect(() => {
    if (!more.current || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) extend(n => n + 1);
    });
    observer.observe(more.current);
    return () => observer.disconnect();
  }, [visible.length, posts.length]);

  if (!posts.length) return <p>{t.gallery.empty}</p>;
  return <>
    <div className={s.grid}>
      {visible.map(post => {
        const who = person || post.people[0];
        const people = members.filter(m => post.people.includes(m.id));
        const name = people.find(m => m.id === who)?.name;
        const photo = post.photos.find(p => p.by === who) ?? post.photos[0];
        const type = nameOf(post.type);
        const day = Number(post.date.slice(-2)).toLocaleString(locale);
        const status = photo?.once && (photo.by === me.id
          ? photo.seenBy.length ? t.gallery.seen(photo.seenBy.length) : t.gallery.unseen
          : photo.opened ? t.gallery.opened : t.gallery.once);
        const caption = <>{profile ? type : name} <b>{day}</b></>;
        return <div key={post.id} className={s.tile}>
          <button onClick={() => open({post: post.id, photo: photo?.id})}
            aria-label={[type, day, ...people.map(m => m.name), status].filter(Boolean).join(", ")}>
            {!photo?.once
              ? <Image unoptimized fill src={photo ? photoUrl(photo.id) : pictureOf(post.type)} alt="" />
              : <span><span className={s.secretType}>{type}</span><strong>{status}</strong></span>}
            {people.length > 1 && <span className={s.faces}><Faces people={people} /></span>}
          </button>
          {profile ? <span>{caption}</span> :
            <Link href={`/g/${id}/personas/${who}`}>{caption}</Link>}
        </div>;
      })}
      {visible.length < posts.length && <button ref={more} onClick={() => extend(n => n+1)}>{t.more}</button>}
    </div>
    {start && <PhotoViewer posts={posts} start={start} onClose={() => {
      open(undefined);
      router.refresh();
    }} />}
  </>;
}
