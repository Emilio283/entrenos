import { type commentFocus, glide } from "@/components/responses/comments";
import { Feedback, Loading } from "@/components/ui/feedback";
import { useLayoutEffect, useState, type ReactNode, type RefCallback } from "react";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Button } from "@/components/ui/button";
import { openOnce, RequestError } from "@/lib/client/workouts";
import type { Post, PostPhoto } from "@/lib/domain/posts";
import { access, viewerPeople } from "./story";
import { Caption } from "@/components/post/caption";
import { Picture, Stage } from "./stage";
import styles from "./viewer.module.css";

type Opened = { photo: Blob; note: string | null };

type Props = {
  loading?: boolean;
  frame: RefCallback<HTMLSpanElement>;
  note?: string;
  slideId: string;
  pending: boolean;
  setPending: (pending: boolean) => void;
  post: Post;
  photo?: PostPhoto;
  consumed: boolean;
  mark: (id: string) => void;
  onReveal: () => void;
  close: () => void;
  move?: (step: number) => boolean;
  children: ReactNode;
  footer?: (post: Post, column: HTMLDivElement | null) => ReactNode;
};

type Bounds = Pick<DOMRect, "top" | "bottom">;

export function keyboardOffset(view: Bounds, row: Bounds) {
  const top = row.top - view.top - 12;
  const bottom = row.bottom - view.bottom + 12;
  return top < bottom || top < 0 ? top : Math.max(0, bottom);
}

export function watchColumn(column: HTMLElement, media: HTMLElement) {
  type Focus = Element | ReturnType<typeof commentFocus>;
  let focusTarget: Focus | undefined;
  let home: number | undefined;
  let settledHeight: number | undefined;
  let cancel: (() => void) | undefined;

  function release() {
    cancel?.();
    cancel = focusTarget = home = settledHeight = undefined;
  }
  function resize() {
    if (!column.clientHeight) return;
    const sideways = getComputedStyle(media).position === "absolute";
    if (!column.closest("[data-keyboard]")) {
      if (sideways) column.style.removeProperty("--photo-height");
      else column.style.setProperty("--photo-height", media.offsetHeight + "px");
      if (home !== undefined) {
        const to = home;
        release();
        cancel = glide(column, to, undefined, "adjust");
      }
      return;
    }
    const target = typeof focusTarget === "function" ? focusTarget(sideways) : focusTarget;
    if (!target || !column.contains(target) || !target.getClientRects().length) return;
    const height = typeof focusTarget === "function" ? globalThis.visualViewport?.height : undefined;
    // A suggestion bar can change the viewport after the opening glide has settled.
    if (settledHeight && height && height !== settledHeight && Math.abs(height - settledHeight) < 64) {
      settledHeight = height;
      return;
    }
    settledHeight = undefined;
    home ??= column.scrollTop;
    cancel?.();
    const delta = keyboardOffset(column.getBoundingClientRect(), target.getBoundingClientRect());
    cancel = glide(column, column.scrollTop + delta, () => { settledHeight = height; }, "adjust");
  }
  function focus(event: Event) {
    settledHeight = undefined;
    focusTarget = (event as CustomEvent<Focus>).detail;
    if (!focusTarget) release();
    else if (column.closest("[data-keyboard]")) resize();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(column);
  column.addEventListener("commentfocus", focus);
  column.addEventListener("pointerdown", release);
  column.addEventListener("wheel", release);
  return () => {
    release();
    observer.disconnect();
    column.removeEventListener("commentfocus", focus);
    column.removeEventListener("pointerdown", release);
    column.removeEventListener("wheel", release);
  };
}

export function Slide({ frame, loading, note, slideId, pending, setPending, post, photo, consumed, mark, onReveal, close, move, children, footer }: Props) {
  const { t } = useText();
  const group = useGroup();
  const { me } = group;
  const [column, setColumn] = useState<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const media = column?.firstElementChild;
    if (!column || !(media instanceof HTMLElement)) return;
    return watchColumn(column, media);
  }, [column]);
  useLayoutEffect(() => {
    column?.scrollTo(0, 0);
  }, [column, slideId]);
  const [opened, setOpened] = useState<Opened>();
  const [failed, setFailed] = useState(false);
  const mode = photo && access(photo, me.id, consumed);
  const author = photo && viewerPeople(group, [photo.by])[0];
  const own = photo?.once && photo.by === me.id;
  const seen = viewerPeople(group, photo?.seenBy ?? []).filter(m => m.id !== me.id);

  async function reveal() {
    if (!photo || pending) return;
    setPending(true);
    try {
      const data = await openOnce(photo.id);
      setOpened(data);
      if (!own) mark(photo.id);
    } catch (error) {
      if (!own && error instanceof RequestError && error.code === "already_seen") mark(photo.id);
      else setFailed(true);
      setPending(false);
    } finally {
      onReveal();
    }
  }

  const description = opened?.note ?? note;
  const current = (opened || consumed) && !own
    ? { ...post, photos: post.photos.map(p => p.id === photo?.id ? { ...p, opened: true } : p) }
    : post;

  return (
    <>
      <div ref={setColumn} className={styles.column}>
        <div className={styles.media} data-post={post.id} data-by={photo?.by} data-photo={photo?.once ? undefined : photo?.id} data-once={photo?.once}>
          <Stage move={move} close={close}>
            {!photo || mode === "public" ? <span className={styles.photoFrame} ref={frame} role="status" /> :
              opened ? <Picture source={opened.photo} onReady={() => setPending(false)} alt={author ? t.post.photo(author.name) : t.post.viewer} /> :
              mode === "cover" ? (
                <div className={styles.cover}>
                  {failed && <Feedback>{t.post.failed}</Feedback>}
                  <Button busyLabel={pending ? t.loading : undefined} onClick={reveal}>{t.post.once}</Button>
                </div>
              ) : <span>{t.post.seen}</span>}
            {(loading || (opened && pending)) && <Loading overlay size={28} />}
          </Stage>
          {!photo && description && <Caption key={slideId} text={description} viewer large />}
          {own && <small className={styles.seen}>{t.post.seenBy(seen.map(m => m.name))}</small>}
        </div>
        <div className={styles.description}>
          {photo && description && <Caption key={slideId} text={description} viewer large={false} />}
        </div>
      </div>
      <div className={styles.footer}>
        {children}
        <div className={styles.responses} key={`responses:${slideId}`}>{footer?.(current, column)}</div>
      </div>
    </>
  );
}
