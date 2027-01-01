import { useLayoutEffect, useRef } from "react";
import { AlsoShare } from "@/components/share/also-share";
import { WhatsApp } from "@/components/share/whatsapp";
import { Pencil } from "lucide-react";
import { useText } from "@/components/language";
import { useTypes } from "@/components/group/types";
import { namesOf } from "@/lib/text/names";
import { participants } from "@/components/group/people";
import { useGroup } from "@/components/group/context";
import { Button } from "@/components/ui/button";
import { FlipNumber } from "@/components/ui/flip-number";
import { Faces } from "@/components/ui/faces";
import { notePreview, previewPhoto } from "./rules";
import type { Post } from "@/lib/domain/posts";
import { countFor } from "@/lib/domain/workouts";
import { Photo } from "./photo";
import s from "./log.module.css";

export function Done({ post, file, posts, onEdit, onClose }: {
  post: Post;
  file: Blob | null;
  posts: Post[];
  onEdit: () => void;
  onClose: () => void;
}) {
  const { me, members, name } = useGroup();
  const { t, locale } = useText();
  const { nameOf, pictureOf } = useTypes();
  const people = participants(post.people, members);
  const note = post.notes.find(n => n.by === me.id)?.text;
  const companions = people.filter(person => person.id !== me.id);
  const names = namesOf(companions, locale, t.camera.you);
  const photo = previewPhoto(post.photos, me.id);
  const others = posts.filter(item => item.id !== post.id && item.date.startsWith(post.date.slice(0, 4)));
  const total = countFor([...others, post], me.id);
  const editable = post.mine || photo?.by === me.id;
  const Hero = editable ? "button" : "div";
  return <main className={s.done}>
    <Hero className={s.hero} data-photo={!!file || !photo?.once} onClick={editable ? onEdit : undefined}>
      <Photo file={file} photo={photo} url={pictureOf(post.type)}/>
      {editable && <span className={s.pencil}><Pencil aria-label={t.edit} size={22} strokeWidth={1.75}/></span>}
      <span className={s.top}>
        <strong className={s.group}>{name}</strong>
        {photo?.once && <span className={s.badge} aria-label={t.camera.once} role="img">{(1).toLocaleString(locale)}</span>}
      </span>
      <span className={s.summary}>
        <span className={s.number}><FlipNumber value={total}/></span>
        <strong>{nameOf(post.type)}</strong>
        {note && <DoneNote text={note}/>}
        <span className={s.names}><Faces people={people}/>
          {names}
        </span>
      </span>
    </Hero>
    <div className={s.rows}><AlsoShare postId={post.id}/></div>
    <div className={s.actions}>
      <WhatsApp post={post}/>
      <Button className={s.finish} onClick={onClose}>{t.camera.done}</Button>
    </div>
  </main>;
}

function DoneNote({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const node = ref.current!;
    function fit() {
      node.textContent = notePreview(text, value => {
        node.textContent = value;
        return node.scrollHeight <= node.clientHeight;
      });
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    return () => observer.disconnect();
  }, [text]);
  return <>
    <span className="sr-only">{text}</span>
    <span className={s.note} ref={ref} aria-hidden />
  </>;
}
