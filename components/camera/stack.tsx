import { useState } from "react";
import Link from "next/link";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Photo } from "@/components/log/photo";
import { PhotoViewer } from "@/components/viewer/photo-viewer";
import { PostMenu } from "@/components/post/post-menu";
import { photoUrl } from "@/lib/client/workouts";
import type { Post } from "@/lib/domain/posts";
import s from "./screen.module.css";

export function Stack({ posts, onEdit }: { posts: Post[]; onEdit: (post: Post) => void }) {
  const { me, id, today } = useGroup();
  const { t: { camera: c } } = useText();
  const [seen, setSeen] = useState<string[]>([]);
  const [start, setStart] = useState<{ post: string; photo?: string }>();
  const fresh = posts.filter(post => !post.mine && post.date === today && !seen.includes(post.id)
    && post.photos.some(photo => photo.by !== me.id && !photo.opened));
  const post = fresh[0] ?? posts.find(item => item.photos.some(photo => photo.by === me.id));
  if (!post) return <Link className={s.link} href={`/g/${encodeURIComponent(id)}/galeria`}>{c.gallery}</Link>;
  const photo = post.photos.find(item => fresh.length ? item.by !== me.id && !item.opened : item.by === me.id)!;
  return <>
    <button className={s.stack} onClick={() => setStart({ post: post.id, photo: photo.id })}>
      <span data-many={fresh.length > 1}>
        {photo.once ? c.once : <Photo url={photoUrl(photo.id)}/>}
      </span>
      {fresh.length ? c.fresh(fresh.length) : c.mine}
    </button>
    {start && <PhotoViewer posts={fresh.length ? fresh : posts} start={start}
      footer={item => <PostMenu post={item} onEdit={() => onEdit(item)}/>}
      onClose={() => {
        setSeen([...seen, start.post]);
        setStart(undefined);
      }}/>}
  </>;
}
