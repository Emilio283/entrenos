import { useState, type ReactNode, type RefObject } from "react";
import { useRouter } from "next/navigation";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Button } from "@/components/ui/button";
import { openOnce } from "@/lib/client/workouts";
import type { Post, PostPhoto } from "@/lib/domain/posts";
import { access } from "./story";
import type { Description } from "./use-picture";
import { Picture, Stage } from "./stage";
import styles from "./viewer.module.css";

type Opened = { photo: Blob; note: string | null };

type Props = {
  frame: RefObject<HTMLSpanElement | null>;
  caption?: Description;
  pending: boolean;
  setPending: (pending: boolean) => void;
  post: Post;
  photo?: PostPhoto;
  consumed: boolean;
  mark: (id: string) => void;
  close: () => void;
  move: (step: number) => void;
  children: ReactNode;
  footer?: (post: Post) => ReactNode;
};

export function Slide({ frame, caption, pending, setPending, post, photo, consumed, mark, close, move, children, footer }: Props) {
  const { t } = useText();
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
      setOpened(data instanceof Blob ? { photo: data, note: null } : data);
      if (!own) mark(photo.id);
    } catch {
      setFailed(true);
      setPending(false);
    } finally {
      router.refresh();
    }
  }

  const description = opened?.note ?? caption?.text;
  const current = opened && !own
    ? { ...post, photos: post.photos.map(p => p.id === photo?.id ? { ...p, opened: true } : p) }
    : post;

  return (
    <>
      <div className={styles.media}>
        <Stage move={move} close={close}>
          {!photo || mode === "public" ? <span ref={frame} role="status" /> :
            opened ? <Picture source={opened.photo} onReady={() => setPending(false)} alt={author ? t.post.photo(author.name) : t.post.viewer} /> :
            mode === "cover" ? (
              <div className={styles.cover}>
                {failed && <span role="alert">{t.post.failed}</span>}
                <Button disabled={pending} onClick={reveal}>{t.post.once}</Button>
              </div>
            ) : <span>{t.post.seen}</span>}
        </Stage>
        {description && <Caption key={caption?.id} text={description} fallback={caption?.fallback} />}
        {own && <small className={styles.seen}>{t.post.seenBy(seen.map(m => m.name))}</small>}
      </div>
      <div className={styles.footer}>
        {children}
        <div className={styles.responses} key={post.id}>{footer?.(current)}</div>
      </div>
    </>
  );
}

function Caption({ text, fallback }: { text: string; fallback?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <button type="button" className={styles.caption} data-fallback={fallback}
      aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      <span>{text}</span>
    </button>
  );
}
