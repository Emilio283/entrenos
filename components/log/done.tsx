import { useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { receipt } from "@/lib/domain/share";
import { AlsoShare } from "@/components/share/also-share";
import { WhatsApp } from "@/components/share/whatsapp";
import { Pencil } from "lucide-react";
import { useText } from "@/components/language";
import { useTypes } from "@/components/group/types";
import { frames } from "./frame";
import { participants } from "@/components/group/people";
import { useLeave } from "@/components/ui/leave";
import { useGroup } from "@/components/group/context";
import { closeForLink } from "@/components/ui/track-back";
import { Button } from "@/components/ui/button";
import { FlipNumber } from "@/components/ui/flip-number";
import { notePreview, previewPhoto } from "./rules";
import type { Post } from "@/lib/domain/posts";
import { countFor } from "@/lib/domain/workouts";
import { Photo } from "./photo";
import s from "./log.module.css";

export function editMoved(group: string, post: string, panel: boolean, close: () => void,
  router: Pick<ReturnType<typeof useRouter>, "push" | "replace">) {
  const path = "/g/"+encodeURIComponent(group)+"?edit="+encodeURIComponent(post);
  if (panel) {
    closeForLink(close);
    router.replace(path);
  } else {
    close();
    router.push(path);
  }
}

export function Done({ post, file, posts, onEdit, onClose }: {
  post: Post;
  file: Blob | null;
  posts: Post[];
  onEdit: () => void;
  onClose: () => void;
}) {
  const { id, me, members } = useGroup();
  const router = useRouter();
  const leave = useLeave();
  const [source, setSource] = useState<ReturnType<typeof receipt>>();
  const moved = source && source.id !== id;
  const { t } = useText();
  const { nameOf, pictureOf } = useTypes();
  const people = moved ? source.people : participants(post.people, members);
  const note = post.notes.find(n => n.by === me.id)?.text;
  const companions = people.filter(person => person.id !== me.id);
  const names = [t.camera.you, ...companions.map(person => person.name)].join(" · ");
  const [frame] = useState(() => frames.get(post));
  const finish = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    frames.delete(post);
    finish.current?.focus({ preventScroll: true });
  }, [post]);
  const photo = previewPhoto(post.photos, me.id);
  const others = posts.filter(item => item.id !== post.id && item.date.startsWith(post.date.slice(0, 4)));
  const total = source?.count ?? countFor([...others, post], me.id);
  function edit(event: React.MouseEvent<HTMLElement>) {
    const panel = !!event.currentTarget.closest("dialog");
    leave(moved ? () => editMoved(source.id, post.id, panel, onClose, router) : onEdit);
  }
  const editable = post.mine || photo?.by === me.id;
  const Hero = editable ? "button" : "div";
  return <WhatsApp key={post.id} post={post} source={source}>{(open, whatsapp) =>
    <main className={s.done}>
      <div className={s.bar}><b role="status">{t.camera.saved}</b></div>
      <div className={s.summary}>
        <Hero className={s.hero} style={{ height: frame?.offset ? `calc(100cqh - ${frame.offset}px)` : undefined }} onClick={editable ? edit : undefined}
          data-press={editable ? "" : undefined} aria-label={editable ? t.edit : undefined}>
          {!(open && photo?.once) && <Photo file={file} photo={photo} url={pictureOf(post.type)}/>}
          {editable && <span className={s.pencil}><Pencil aria-hidden size={22} strokeWidth={1.75}/></span>}
          {photo?.once && <span className={s.badge} aria-label={t.camera.once} role="img">1</span>}
          <span className={s.number}><FlipNumber key={total} previous={source ? undefined : frame?.previous} value={total} tiles/></span>
        </Hero>
        <div className={s.result}>
          <h2>{nameOf(post.type)}</h2>
          {note && !(open && photo?.once) && <DoneNote text={note}/>}
          <p>{names}</p>
          <AlsoShare postId={post.id} onChange={setSource}/>
        </div>
      </div>
      <div className={s.actions}>
        <Button ref={finish} onClick={() => leave(onClose)}>{t.camera.done}</Button>
        {whatsapp}
      </div>
    </main>}
  </WhatsApp>;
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
