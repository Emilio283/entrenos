import { type ComponentType } from "react";
import { Pencil } from "lucide-react";
import { useText } from "@/components/language";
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
  const people = members.filter(member => post.people.includes(member.id));
  const photo = post.photos.find(item => item.by === me.id);
  const others = posts.filter(item => item.id !== post.id && item.date.startsWith(post.date.slice(0, 4)));
  const total = countFor([...others, post], me.id);
  const Hero = post.mine ? "button" : "div";
  return <main className={s.done}>
    <strong className={s.group}>{name}</strong>
    <Hero className={s.hero} data-photo={!!photo} onClick={post.mine ? onEdit : undefined}>
      {photo && <Photo file={file} url={photoUrl(photo.id)}/>}
      {post.mine && <span className={s.pencil}><Pencil aria-label={t.edit} size={22} strokeWidth={1.75}/></span>}
      {photo?.once && <span className={s.badge}><span aria-label={t.camera.once} role="img">{(1).toLocaleString(locale)}</span></span>}
      <span className={s.summary}>
        <span className={s.number}><FlipNumber value={total}/></span>
        <strong>{t.types[post.type]}</strong>
        <span className={s.names}><Faces people={people}/>
          {new Intl.ListFormat(locale).format(people.map(person => person.name))}
        </span>
      </span>
    </Hero>
    {AlsoShare && <div className={s.rows}><AlsoShare postId={post.id}/></div>}
    <div className={s.actions}>
      <Button onClick={onClose}>{t.camera.done}</Button>
      {WhatsApp && <WhatsApp post={post}/>}
    </div>
  </main>;
}
