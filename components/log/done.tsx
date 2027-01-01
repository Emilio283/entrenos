import { type ComponentType } from "react";
import { Pencil } from "lucide-react";
import { useText } from "@/components/language";
import { useTypes } from "@/components/group/types";
import { useGroup } from "@/components/group/context";
import { Button } from "@/components/ui/button";
import { FlipNumber } from "@/components/ui/flip-number";
import { Faces } from "@/components/ui/faces";
import { photoUrl } from "@/lib/client/workouts";
import type { Post } from "@/lib/domain/posts";
import { countFor } from "@/lib/domain/workouts";
import { Photo } from "./photo";
import s from "./log.module.css";

export type Sharing = {
  AlsoShare?: ComponentType<{ postId: string }>;
  WhatsApp?: ComponentType<{ post: Post }>;
};

export function Done({ post, file, posts, onEdit, onClose, AlsoShare, WhatsApp }: Sharing & {
  post: Post;
  file: Blob | null;
  posts: Post[];
  onEdit: () => void;
  onClose: () => void;
}) {
  const { me, members, name } = useGroup();
  const { t, locale } = useText();
  const { nameOf } = useTypes();
  const people = post.people.flatMap(id => members.filter(member => member.id === id));
  const companions = people.filter(person => person.id !== me.id);
  const names = companions.length > 3 ? t.camera.more(companions.length)
    : new Intl.ListFormat(locale).format([t.camera.you, ...companions.map(person => person.name)]);
  const photo = post.photos.find(item => item.by === me.id) ?? post.photos.find(item => !item.once);
  const others = posts.filter(item => item.id !== post.id && item.date.startsWith(post.date.slice(0, 4)));
  const total = countFor([...others, post], me.id);
  const Hero = post.mine ? "button" : "div";
  return <main className={s.done}>
    <Hero className={s.hero} data-photo={!!photo} onClick={post.mine ? onEdit : undefined}>
      {photo && <Photo file={file} url={photoUrl(photo.id)}/>}
      {post.mine && <span className={s.pencil}><Pencil aria-label={t.edit} size={22} strokeWidth={1.75}/></span>}
      <span className={s.top}>
        <strong className={s.group}>{name}</strong>
        {photo?.once && <span className={s.badge} aria-label={t.camera.once} role="img">{(1).toLocaleString(locale)}</span>}
      </span>
      <span className={s.summary}>
        <span className={s.number}><FlipNumber value={total}/></span>
        <strong>{nameOf(post.type)}</strong>
        <span className={s.names}><Faces people={people}/>
          {names}
        </span>
      </span>
    </Hero>
    {AlsoShare && <div className={s.rows}><AlsoShare postId={post.id}/></div>}
    <div className={s.actions}>
      {WhatsApp && <WhatsApp post={post}/>}
      <Button className={s.finish} onClick={onClose}>{t.camera.done}</Button>
    </div>
  </main>;
}
