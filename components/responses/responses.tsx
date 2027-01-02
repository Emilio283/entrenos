"use client";

import { Heart, Image as PhotoIcon, MessageCircle } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { Avatar } from "@/components/avatar";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import type { Post } from "@/lib/domain/posts";
import { kinds, type Kind } from "@/lib/domain/responses";
import { Comments, Denied } from "./comments";
import { useThread, type Threads } from "./use-thread";
import styles from "./responses.module.css";

const emoji = { heart: "❤️", fire: "🔥", strong: "💪", clap: "👏", laugh: "😂" };
type Props = { post: Post; full?: boolean; threads?: Threads; target?: string; onComments?: () => void };

export function Responses(props: Props) {
  const { id, me } = useGroup();
  const { post } = props;
  return <Controls key={JSON.stringify([id, me.id, post.id, post.photos.map(p => p.opened)])} {...props} />;
}

function Controls({ post, full, threads, target, onComments }: Props) {
  const { me, members } = useGroup();
  const { t, locale } = useText();
  const copy = t.responses;
  const thread = useThread(post, !!full, threads);
  const { data, write, pending, failed, denied, forget } = thread;
  const [held, hold] = useState(false);
  const expire = useEffectEvent(forget);
  useEffect(() => {
    if (!denied || full || held) return;
    const timer = setTimeout(expire, 8000);
    return () => clearTimeout(timer);
  }, [denied, full, held]);
  const [open, setOpen] = useState(target !== undefined);
  const [voters, setVoters] = useState(false);
  const loading = !data && !failed;
  const unlocked = !!data?.comments || (loading && !post.photos.some(p => p.once && p.by !== me.id && !p.opened));
  const showing = full && open && unlocked;
  const reactions = data?.reactions ?? [];
  const mine = reactions.find(r => r.by === me.id)?.kind;
  const number = new Intl.NumberFormat(locale);
  const count = number.format(data?.count ?? 0);
  const total = number.format(reactions.length);
  function react(kind: Kind) {
    return write("PUT", { kind: mine === kind ? null : kind });
  }
  return <div className={styles.root} data-full={full} aria-busy={loading} onClick={e => e.stopPropagation()}
    onPointerEnter={event => hold(event.pointerType === "mouse")} onPointerLeave={() => hold(false)}
    onFocus={event => hold(event.target.matches(":focus-visible"))} onBlur={() => hold(false)}>
    {denied && !full && <Denied {...denied} />}
    {failed && <div role="alert">{failed === "write" ? t.saveFailed : t.failed}
      {failed === "read" && <Button kind="quiet" onClick={thread.retry}>{t.retry}</Button>}
    </div>}
    <div className={styles.summary}>
      {!full && unlocked && <button type="button" className={styles.heart}
        aria-label={mine ? copy.retract(copy.names[mine]) : copy.give}
        disabled={loading || pending} onClick={() => react(mine ?? "heart")}>
        {mine ? emoji[mine] : <Heart aria-hidden />}
      </button>}
      {!!reactions.length && <button type="button" className={styles.total} aria-label={copy.viewReactions(total)}
        onClick={() => setVoters(true)}>
        {[...new Set(reactions.map(r => emoji[r.kind]))].slice(0, 3).join("")}<b>{total}</b>
      </button>}
      <button type="button" className={styles.talk} disabled={!data || (full && !unlocked)}
        aria-label={showing ? copy.photo : data ? copy.commentCount(count) : copy.comments}
        onClick={onComments ?? (() => setOpen(!open))}>
        {showing ? <PhotoIcon aria-hidden /> : <><MessageCircle aria-hidden />{data && count}</>}
      </button>
    </div>
    <Sheet kind="bottom" open={voters} title={copy.reactions} onClose={() => setVoters(false)}>
      <h2 className={styles.title}>{copy.reactions}</h2>
      {reactions.map(({ by, kind }) => {
        const person = members.find(m => m.id === by);
        return person && <div className={styles.person} key={by}>
          <Avatar person={person} size={32} /><b>{person.name}</b>
          <span role="img" aria-label={copy.names[kind]}>{emoji[kind]}</span>
        </div>;
      })}
    </Sheet>
    {full && (unlocked || failed === "read") && <Comments thread={thread} notes={data?.comments ?? []} open={open}
      target={target} show={() => setOpen(true)}>
      {denied && !denied.comment && <Denied {...denied} />}
      {unlocked && <div className={styles.choices}>
        {kinds.map(kind => <button key={kind} type="button" aria-label={copy.names[kind]}
          aria-pressed={mine === kind} disabled={loading || pending} onClick={() => react(kind)}>
          {emoji[kind]}
        </button>)}
      </div>}
    </Comments>}
  </div>;
}
