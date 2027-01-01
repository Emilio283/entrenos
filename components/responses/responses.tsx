"use client";

import { Heart, Image as PhotoIcon, MessageCircle } from "lucide-react";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { useGroup } from "@/components/group/context";
import { useText } from "@/components/language";
import { Sheet } from "@/components/ui/sheet";
import { PhotoViewer } from "@/components/viewer/photo-viewer";
import type { Post } from "@/lib/domain/posts";
import { kinds, type Kind } from "@/lib/domain/responses";
import { Comments } from "./comments";
import { useThread } from "./use-thread";
import styles from "./responses.module.css";

const emoji = { heart: "❤️", fire: "🔥", strong: "💪", clap: "👏", laugh: "😂" };
type Props = { post: Post; full?: boolean; target?: string; posts?: Post[] };

export function Responses(props: Props) {
  const { id, me } = useGroup();
  const { post } = props;
  return <Controls key={JSON.stringify([id, me.id, post.id, post.photos.map(p => p.opened)])} {...props} />;
}

function Controls({ post, full, target, posts }: Props) {
  const { me, members } = useGroup();
  const { t, locale } = useText();
  const copy = t.responses;
  const thread = useThread(post.id, !!full);
  const { data, write, pending, failed } = thread;
  const [open, setOpen] = useState(target !== undefined);
  const [voters, setVoters] = useState(false);
  const reactions = data?.reactions ?? [];
  const mine = reactions.find(r => r.by === me.id)?.kind;
  const number = new Intl.NumberFormat(locale);
  const count = number.format(data?.count ?? 0);
  const total = number.format(reactions.length);
  function react(kind: Kind) {
    return write("PUT", { kind: mine === kind ? null : kind });
  }
  return <div className={styles.root} onClick={e => e.stopPropagation()}>
    {failed && <p role="alert">{data ? t.saveFailed : t.failed}</p>}
    {data && <div className={styles.summary}>
      {!full && data.comments && <button type="button" className={styles.heart}
        aria-label={mine ? copy.retract(copy.names[mine]) : copy.give}
        disabled={pending} onClick={() => react(mine ?? "heart")}>
        {mine ? emoji[mine] : <Heart aria-hidden />}
      </button>}
      {!!reactions.length && <button type="button" aria-label={copy.reactions + ", " + total}
        onClick={() => setVoters(true)}>
        {[...new Set(reactions.map(r => emoji[r.kind]))].slice(0, 3).join("")} <b>{total}</b>
      </button>}
      <button type="button" className={styles.talk} disabled={full && !data.comments}
        aria-label={full && open && data.comments ? copy.photo : copy.comments + ", " + count}
        onClick={() => setOpen(!open)}>
        {full && open && data.comments ? <PhotoIcon aria-hidden /> : <><MessageCircle aria-hidden />{count}</>}
      </button>
    </div>}
    <Sheet kind="bottom" open={voters} title={copy.reactions} onClose={() => setVoters(false)}>
      {reactions.map(({ by, kind }) => {
        const person = members.find(m => m.id === by);
        return person && <div className={styles.person} key={by}>
          <Avatar person={person} size={32} /><b>{person.name}</b>
          <span role="img" aria-label={copy.names[kind]}>{emoji[kind]}</span>
        </div>;
      })}
    </Sheet>
    {full && data?.comments && <Comments thread={thread} notes={data.comments} open={open}
      target={target} show={() => setOpen(true)}>
      <div className={styles.choices}>
        {kinds.map(kind => <button key={kind} type="button" aria-label={copy.names[kind]}
          aria-pressed={mine === kind} disabled={pending} onClick={() => react(kind)}>
          {emoji[kind]}
        </button>)}
      </div>
    </Comments>}
    {!full && open && <PhotoViewer posts={posts ?? [post]} start={{ post: post.id }} onClose={() => setOpen(false)}
      footer={current => <Responses post={current} full target={current.id === post.id ? "" : undefined} />} />}
  </div>;
}
