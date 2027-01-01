import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTypes } from "@/components/group/types";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Button } from "@/components/ui/button";
import { openOnce, photoUrl } from "@/lib/client/workouts";
import type { Post, PostPhoto } from "@/lib/domain/posts";
import { access } from "./story";
import { Caption } from "@/components/post/caption";
import { Picture, Stage } from "./stage";
import styles from "./viewer.module.css";

type Opened = { photo: Blob; note: string | null };

type Props = {
  pending: boolean;
  setPending: (pending: boolean) => void;
  post: Post;
  photo?: PostPhoto;
  note?: string;
  consumed: boolean;
  mark: (id: string) => void;
  close: () => void;
  move: (step: number) => void;
  children: ReactNode;
  footer?: (post: Post) => ReactNode;
};

export function Slide({ pending, setPending, post, photo, note, consumed, mark, close, move, children, footer }: Props) {
  const { t } = useText();
  const { pictureOf } = useTypes();
  const { me, members } = useGroup();
  const router = useRouter();
  const [opened, setOpened] = useState<Opened>();
  const [failed, setFailed] = useState(false);
  const mode = photo && access(photo, me.id, consumed);
  const author = members.find(m => m.id === photo?.by);
  const own = photo?.once && photo.by === me.id;
  const seen = members.filter(m => photo?.seenBy.includes(m.id) && m.id !== me.id);

  async function reveal() {
    if (!photo || pending) return;
    setPending(true);
    try {
      const data = await openOnce(photo.id);
      setOpened(data);
      if (!own) mark(photo.id);
    } catch {
      setFailed(true);
      setPending(false);
    } finally {
      router.refresh();
    }
  }

  const source = opened?.photo ?? (photo && mode === "public" ? photoUrl(photo.id) : null);
  const current = opened && !own
    ? { ...post, photos: post.photos.map(p => p.id === photo?.id ? { ...p, opened: true } : p) }
    : post;

  return (
    <>
      <Stage move={move} close={close}>
        {!photo ? <Picture source={pictureOf(post.type)} alt={t.post.empty} /> :
          source ? <Picture source={source} onReady={opened && (() => setPending(false))} alt={author ? t.post.photo(author.name) : t.post.viewer} /> :
          mode === "cover" ? (
            <div className={styles.cover}>
              {failed && <span role="alert">{t.post.failed}</span>}
              <Button disabled={pending} onClick={reveal}>{t.post.once}</Button>
            </div>
          ) : <span>{t.post.seen}</span>}
        <Caption viewer large={!photo} text={opened?.note ?? note} />
      </Stage>
      {own && <small className={styles.seen}>{t.post.seenBy(seen.map(m => m.name))}</small>}
      {children}
      {footer && <div className={styles.footer}>{footer(current)}</div>}
    </>
  );
}
